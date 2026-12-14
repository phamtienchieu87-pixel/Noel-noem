from pathlib import Path
import os
import subprocess
import time
import urllib.request
import test_trees


class CloudflareAPITests(test_trees.TreeAPITests):
    @classmethod
    def start_server(cls):
        environment = {**os.environ, 'TREE_DATABASE_PATH': str(cls.db_path), 'PORT': str(cls.port)}
        cls.process = subprocess.Popen(['node', str(Path(__file__).resolve().parents[2] / 'cloudflare' / 'preview.mjs')],
            env=environment, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(100):
            try:
                with urllib.request.urlopen(cls.base + '/health', timeout=.5):
                    return
            except OSError:
                if cls.process.poll() is not None:
                    raise RuntimeError('Cloudflare API test server did not start')
                time.sleep(.05)
        cls.process.terminate()
        cls.process.wait(timeout=5)
        raise RuntimeError('Cloudflare API test server startup timed out')
