import concurrent.futures
from datetime import datetime, timedelta, timezone
import json
import os
from pathlib import Path
import socket
import sqlite3
import subprocess
import sys
import tempfile
import time
import unittest
import urllib.error
import urllib.request


class TreeAPITests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.directory = tempfile.TemporaryDirectory()
        cls.db_path = Path(cls.directory.name) / 'trees.sqlite3'
        with socket.socket() as sock:
            sock.bind(('127.0.0.1', 0))
            cls.port = sock.getsockname()[1]
        cls.base = f'http://127.0.0.1:{cls.port}/api'
        cls.start_server()

    @classmethod
    def start_server(cls):
        environment = {**os.environ, 'TREE_DATABASE_PATH': str(cls.db_path), 'PYTHONIOENCODING': 'utf-8'}
        cls.process = subprocess.Popen(
            [sys.executable, '-m', 'uvicorn', 'main:app', '--host', '127.0.0.1', '--port', str(cls.port)],
            cwd=Path(__file__).resolve().parents[1], env=environment,
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
        for _ in range(100):
            try:
                with urllib.request.urlopen(cls.base + '/health', timeout=0.5):
                    return
            except OSError:
                if cls.process.poll() is not None:
                    raise RuntimeError('Test API did not start')
                time.sleep(0.05)
        cls.process.terminate()
        cls.process.wait(timeout=5)
        raise RuntimeError('Test API startup timed out')

    @classmethod
    def tearDownClass(cls):
        cls.process.terminate()
        cls.process.wait(timeout=5)
        cls.directory.cleanup()

    def request(self, path, body=None, token=None, method=None):
        headers = {}
        if body is not None:
            headers['Content-Type'] = 'application/json'
        if token:
            headers['X-Tree-Owner'] = token
        request = urllib.request.Request(self.base + path,
            data=json.dumps(body).encode() if body is not None else None,
            headers=headers, method=method or ('POST' if body is not None else 'GET'))
        try:
            with urllib.request.urlopen(request, timeout=5) as response:
                return response.status, json.load(response), response.headers
        except urllib.error.HTTPError as error:
            return error.code, json.load(error), error.headers

    def setUp(self):
        status, self.tree, _ = self.request('/trees', {
            'owner_name': 'Cây của Linh', 'theme': 'warmnight',
            'unlock_at': (datetime.now(timezone.utc) + timedelta(days=1)).isoformat(),
        })
        self.assertEqual(status, 201)
        self.path = '/trees/' + self.tree['slug']
        self.token = self.tree['owner_token']

    def send_wish(self, **extra):
        return self.request(self.path + '/wishes', {
            'sender_name': 'Bạn thân', 'ornament_type': 'heart',
            'message': 'Một lời chúc riêng tư!', 'client_nonce': 'test-nonce-123', **extra,
        })

    def unlock_tree(self):
        with sqlite3.connect(self.db_path) as connection:
            connection.execute('UPDATE trees SET unlock_at = ? WHERE slug = ?',
                ((datetime.now(timezone.utc) - timedelta(seconds=1)).isoformat(), self.tree['slug']))

    def test_square_is_shared_public_and_does_not_change_private_trees(self):
        status, square, headers = self.request('/square-tree')
        self.assertEqual(status, 200)
        self.assertTrue(square['is_public'])
        self.assertFalse(square['is_owner'])
        self.assertNotIn('owner_token', square)
        self.assertEqual(headers['Cache-Control'], 'no-store')
        self.assertEqual(square['slug'], self.request('/square-tree')[1]['slug'])
        path = '/trees/' + square['slug']
        status, sent, _ = self.request(path + '/wishes', {
            'sender_name': 'Town visitor', 'ornament_type': 'star', 'message': 'A public wish',
            'client_nonce': 'square-public-test',
        })
        self.assertEqual(status, 201)
        wishes = self.request('/square-tree')[1]['wishes']
        self.assertEqual(next(w for w in wishes if w['id'] == sent['wish_id'])['message'], 'A public wish')
        self.assertEqual(self.request(path)[1]['slug'], square['slug'])
        self.send_wish()
        self.assertFalse(self.request(self.path)[1]['is_public'])
        self.assertIsNone(self.request(self.path)[1]['wishes'][0]['message'])

    def test_public_and_owner_cannot_read_before_unlock(self):
        self.assertEqual(self.send_wish()[0], 201)
        for token in (None, 'wrong-token', self.token):
            status, result, headers = self.request(self.path + '?owner_preview=true', token=token)
            self.assertEqual(status, 200)
            self.assertFalse(result['is_unlocked'])
            self.assertIsNone(result['wishes'][0]['message'])
            self.assertNotIn('Một lời chúc riêng tư!', json.dumps(result, ensure_ascii=False))
            self.assertNotIn('owner_token', result)
            self.assertEqual(headers['Cache-Control'], 'no-store')

    def test_only_owner_can_read_opened_letters(self):
        self.send_wish()
        self.unlock_tree()
        for token in (None, 'wrong-token'):
            result = self.request(self.path, token=token)[1]
            self.assertTrue(result['is_unlocked'])
            self.assertFalse(result['is_owner'])
            self.assertIsNone(result['wishes'][0]['message'])
        result = self.request(self.path, token=self.token)[1]
        self.assertTrue(result['is_owner'])
        self.assertEqual(result['wishes'][0]['message'], 'Một lời chúc riêng tư!')

    def test_retry_nonce_does_not_duplicate_wish(self):
        first = self.send_wish()[1]
        second = self.send_wish()[1]
        self.assertEqual(first['wish_id'], second['wish_id'])
        self.assertEqual(self.request(self.path)[1]['wish_count'], 1)
        self.assertEqual(self.send_wish(message='Nội dung khác')[0], 409)

    def test_concurrent_wishes_have_unique_slots(self):
        with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
            statuses = list(pool.map(lambda i: self.send_wish(client_nonce=f'concurrent-{i:03}')[0], range(16)))
        self.assertEqual(statuses, [201] * 16)
        wishes = self.request(self.path)[1]['wishes']
        self.assertEqual([wish['slot'] for wish in wishes], list(range(16)))

    def test_validation(self):
        for changes in ({'message': '   '}, {'message': 'x' * 501},
                        {'ornament_type': 'unknown'}, {'sender_name': 'x' * 33}):
            self.assertEqual(self.send_wish(**changes)[0], 422)
        for changes in ({'owner_name': '   '}, {'unlock_at': '2026-12-25T00:00:00'},
                        {'unlock_at': (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()},
                        {'theme': 'unknown'}):
            body = {'owner_name': 'Linh', 'unlock_at': self.tree['unlock_at'], **changes}
            self.assertEqual(self.request('/trees', body)[0], 422)

    def test_anonymous_name_and_missing_tree(self):
        self.assertEqual(self.send_wish(sender_name='')[0], 201)
        result = self.request(self.path)[1]
        self.assertEqual(result['wishes'][0]['sender_name'], 'Người gửi bí mật')
        self.assertEqual(self.request('/trees/not-found')[0], 404)
        self.assertEqual(self.request('/trees/not-found/wishes', {'message': 'Hello'})[0], 404)

    def test_storage_survives_server_restart(self):
        self.send_wish()
        self.process.terminate()
        self.process.wait(timeout=5)
        type(self).start_server()
        status, result, _ = self.request(self.path, token=self.token)
        self.assertEqual(status, 200)
        self.assertTrue(result['is_owner'])
        self.assertEqual(result['wish_count'], 1)
        with sqlite3.connect(self.db_path) as connection:
            owner_hash = connection.execute('SELECT owner_token_hash FROM trees WHERE slug = ?',
                (self.tree['slug'],)).fetchone()[0]
        self.assertNotEqual(owner_hash, self.token)

    def test_custom_owner_header_is_allowed_by_cors(self):
        request = urllib.request.Request(self.base + self.path, method='OPTIONS', headers={
            'Origin': 'http://localhost:5500', 'Access-Control-Request-Method': 'GET',
            'Access-Control-Request-Headers': 'x-tree-owner',
        })
        with urllib.request.urlopen(request) as response:
            self.assertEqual(response.status, 200)
            self.assertEqual(response.headers['Access-Control-Allow-Origin'], '*')

    def test_unified_server_serves_web_and_does_not_expose_backend_files(self):
        origin = self.base.removesuffix('/api')
        with urllib.request.urlopen(origin + '/') as response:
            self.assertEqual(response.status, 200)
            self.assertIn('text/html', response.headers['Content-Type'])
            self.assertIn(b'canvas-container', response.read())
        with urllib.request.urlopen(origin + '/js/tree-client.js') as response:
            self.assertIn(b'apiBaseURL', response.read())
        for path in ['/backend/main.py', '/.env', '/.git/config', '/../backend/main.py']:
            with self.assertRaises(urllib.error.HTTPError) as failure:
                urllib.request.urlopen(origin + path)
            self.assertEqual(failure.exception.code, 404)


if __name__ == '__main__':
    unittest.main()
