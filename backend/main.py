from contextlib import asynccontextmanager, contextmanager
from datetime import datetime, timedelta, timezone
from hashlib import sha256
from pathlib import Path
from typing import Literal, Optional
import os
import secrets
import sqlite3

from fastapi import FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, field_validator


DEFAULT_DATABASE = (
    Path('/data/trees.sqlite3') if Path('/.dockerenv').exists()
    else Path(__file__).resolve().parent / 'data' / 'trees.sqlite3'
)
DATABASE_PATH = Path(os.environ.get('TREE_DATABASE_PATH', str(DEFAULT_DATABASE)))
OrnamentType = Literal['bauble_red', 'bauble_gold', 'bauble_green', 'star', 'heart', 'bell']
TreeTheme = Literal['starlight', 'aurora', 'warmnight']
MAX_WISHES = 500
SQUARE_TREE_SLUG = 'christmas-town-square'


def now_utc():
    return datetime.now(timezone.utc)


@contextmanager
def database():
    connection = sqlite3.connect(str(DATABASE_PATH), timeout=15)
    connection.row_factory = sqlite3.Row
    connection.execute('PRAGMA foreign_keys = ON')
    try:
        with connection:
            yield connection
    finally:
        connection.close()


def initialize_database():
    DATABASE_PATH.parent.mkdir(parents=True, exist_ok=True)
    with database() as connection:
        connection.execute('PRAGMA journal_mode = WAL')
        connection.executescript('''
            CREATE TABLE IF NOT EXISTS trees (
                slug TEXT PRIMARY KEY,
                owner_name TEXT NOT NULL,
                owner_token_hash TEXT NOT NULL,
                theme TEXT NOT NULL,
                unlock_at TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS wishes (
                id TEXT PRIMARY KEY,
                tree_slug TEXT NOT NULL REFERENCES trees(slug),
                sender_name TEXT NOT NULL,
                ornament_type TEXT NOT NULL,
                message TEXT NOT NULL,
                slot INTEGER NOT NULL,
                created_at TEXT NOT NULL,
                client_nonce TEXT,
                UNIQUE(tree_slug, client_nonce),
                UNIQUE(tree_slug, slot)
            );
            CREATE INDEX IF NOT EXISTS wishes_by_tree ON wishes(tree_slug, slot);
        ''')


@asynccontextmanager
async def lifespan(app):
    initialize_database()
    yield


app = FastAPI(title='Christmas Tree 3D API', version='2.0.0', lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=['*'],
    allow_credentials=False,
    allow_methods=['GET', 'POST', 'OPTIONS'],
    allow_headers=['Content-Type', 'X-Tree-Owner'],
)


@app.middleware('http')
async def no_message_cache(request, call_next):
    response = await call_next(request)
    response.headers['Cache-Control'] = 'no-store'
    return response


class CreateTreeRequest(BaseModel):
    owner_name: str = Field(min_length=1, max_length=40)
    unlock_at: datetime
    theme: TreeTheme = 'starlight'

    @field_validator('owner_name')
    @classmethod
    def clean_name(cls, value):
        value = value.strip()
        if not value:
            raise ValueError('Vui lòng nhập tên chủ cây.')
        return value

    @field_validator('unlock_at')
    @classmethod
    def validate_unlock_at(cls, value):
        if value.tzinfo is None or value.utcoffset() is None:
            raise ValueError('Ngày mở thư phải có múi giờ.')
        value = value.astimezone(timezone.utc)
        if value <= now_utc():
            raise ValueError('Hãy chọn thời điểm mở thư trong tương lai.')
        if value > now_utc() + timedelta(days=366 * 2):
            raise ValueError('Ngày mở thư phải nằm trong hai năm tới.')
        return value


class CreateWishRequest(BaseModel):
    sender_name: str = Field(default='Người gửi bí mật', max_length=32)
    ornament_type: OrnamentType = 'bauble_red'
    message: str = Field(min_length=1, max_length=500)
    client_nonce: Optional[str] = Field(default=None, min_length=8, max_length=80)

    @field_validator('message')
    @classmethod
    def clean_message(cls, value):
        value = value.strip()
        if not value:
            raise ValueError('Lời chúc không được để trống.')
        return value

    @field_validator('sender_name')
    @classmethod
    def clean_sender(cls, value):
        return value.strip() or 'Người gửi bí mật'


def get_tree_row(connection, slug):
    tree = connection.execute('SELECT * FROM trees WHERE slug = ?', (slug,)).fetchone()
    if tree is None:
        raise HTTPException(status_code=404, detail='Không tìm thấy cây thông này.')
    return tree


def public_tree(connection, tree, owner_token=None):
    current_time = now_utc()
    is_public = tree['slug'] == SQUARE_TREE_SLUG
    is_owner = bool(owner_token) and secrets.compare_digest(
        sha256(owner_token.encode()).hexdigest(), tree['owner_token_hash']
    )
    is_unlocked = current_time >= datetime.fromisoformat(tree['unlock_at'])
    rows = connection.execute(
        'SELECT * FROM wishes WHERE tree_slug = ? ORDER BY slot', (tree['slug'],)
    ).fetchall()
    # Query owner_preview không mở khóa: server kiểm tra cả chủ cây và thời điểm.
    wishes = [dict(
        id=row['id'], sender_name=row['sender_name'], ornament_type=row['ornament_type'],
        slot=row['slot'], created_at=row['created_at'],
        message=row['message'] if is_public or (is_owner and is_unlocked) else None,
    ) for row in rows]
    return dict(
        slug=tree['slug'], owner_name=tree['owner_name'], theme=tree['theme'],
        unlock_at=tree['unlock_at'], created_at=tree['created_at'],
        server_time=current_time.isoformat(), is_owner=is_owner, is_unlocked=is_unlocked, is_public=is_public,
        wish_count=len(wishes), max_wishes=MAX_WISHES, wishes=wishes,
    )


@app.get('/api/health')
def health_check():
    with database() as connection:
        connection.execute('SELECT COUNT(*) FROM trees').fetchone()
    return {'status': 'ok', 'service': 'christmas-tree-3d-backend', 'storage': 'sqlite'}


@app.post('/api/trees', status_code=201)
def create_tree(payload: CreateTreeRequest):
    owner_token = secrets.token_urlsafe(32)
    slug = secrets.token_urlsafe(8).lower()
    with database() as connection:
        connection.execute(
            'INSERT INTO trees VALUES (?, ?, ?, ?, ?, ?)',
            (slug, payload.owner_name, sha256(owner_token.encode()).hexdigest(),
             payload.theme, payload.unlock_at.isoformat(), now_utc().isoformat()),
        )
        result = public_tree(connection, get_tree_row(connection, slug), owner_token)
    # Chỉ trả mã quản lý khi tạo cây, không đặt mã trong link công khai.
    return {**result, 'owner_token': owner_token}


@app.get('/api/square-tree')
def square_tree():
    # Mã cây chung dài hơn slug cây cá nhân được tạo ngẫu nhiên, nên không đụng cây riêng cũ.
    with database() as connection:
        connection.execute(
            'INSERT OR IGNORE INTO trees VALUES (?, ?, ?, ?, ?, ?)',
            (SQUARE_TREE_SLUG, 'Quảng trường Giáng sinh', sha256(secrets.token_bytes(32)).hexdigest(),
             'starlight', datetime(2020, 1, 1, tzinfo=timezone.utc).isoformat(), now_utc().isoformat()),
        )
        return public_tree(connection, get_tree_row(connection, SQUARE_TREE_SLUG))


@app.get('/api/trees/{slug}')
def get_tree(slug: str, x_tree_owner: Optional[str] = Header(default=None, max_length=200)):
    with database() as connection:
        return public_tree(connection, get_tree_row(connection, slug), x_tree_owner)


@app.post('/api/trees/{slug}/wishes', status_code=201)
def add_wish(slug: str, payload: CreateWishRequest):
    with database() as connection:
        connection.execute('BEGIN IMMEDIATE')
        get_tree_row(connection, slug)
        if payload.client_nonce:
            existing = connection.execute(
                'SELECT * FROM wishes WHERE tree_slug = ? AND client_nonce = ?',
                (slug, payload.client_nonce),
            ).fetchone()
            if existing:
                if (existing['sender_name'], existing['ornament_type'], existing['message']) != (
                    payload.sender_name, payload.ornament_type, payload.message
                ):
                    raise HTTPException(status_code=409, detail='Lần gửi này đã được dùng. Hãy mở lại biểu mẫu để gửi lời chúc mới.')
                return {'status': 'created', 'wish_id': existing['id']}
        count = connection.execute(
            'SELECT COUNT(*) FROM wishes WHERE tree_slug = ?', (slug,)
        ).fetchone()[0]
        if count >= MAX_WISHES:
            raise HTTPException(status_code=409, detail='Cây đã nhận đủ 500 lời chúc.')
        wish_id = secrets.token_hex(12)
        connection.execute(
            'INSERT INTO wishes VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            (wish_id, slug, payload.sender_name, payload.ornament_type, payload.message,
             count, now_utc().isoformat(), payload.client_nonce),
        )
    return {'status': 'created', 'wish_id': wish_id}


# Một địa chỉ phục vụ cả web và API khi deploy; chế độ hai server local vẫn dùng được.
frontend_directory = Path(os.environ.get('FRONTEND_PATH', str(Path(__file__).resolve().parents[1] / 'frontend')))
if frontend_directory.is_dir():
    app.mount('/', StaticFiles(directory=frontend_directory, html=True), name='frontend')
