# Dự án Cây Thông Noel 3D 360° (Frontend & Backend)

Giao diện HTML/Three.js và API Python FastAPI. Hướng dẫn dưới đây dùng **PowerShell trên Windows**; chạy các lệnh tại thư mục gốc dự án, nơi có `frontend`, `backend` và file README này.

Website công khai: **[noel-19i.pages.dev](https://noel-19i.pages.dev)**. Web/API chạy trên Cloudflare Pages Functions, lời chúc lưu trong Cloudflare D1; không cần giữ máy cá nhân bật.

## Vào thị trấn và gửi lời chúc

1. Mở website: lần đầu chọn tên, trang phục (áo dạ / áo len / áo phao) và màu áo, rồi bấm **Đến quảng trường**. Có bản xem trước trang phục. Intro chưa được thêm; hiện vào thẳng bước chọn đồ.
2. Những lần sau tự vào quảng trường bằng trang phục đã lưu. **Trang phục** trong bảng điều khiển cho phép đổi đồ hoặc tên.
3. Bấm **cây thông lớn** ở quảng trường để viết lời chúc, chọn một trong sáu món trang trí và bấm **Gửi & treo lên cây**. Món trang trí tự xuất hiện trên cây; không cần kéo thả. Lời chúc trên cây chung được **công khai**, tối đa 500 ký tự, 500 lời chúc mỗi cây.
4. Trong hộp gửi có **Đọc lời chúc** và **Chia sẻ cây**. Những người khác đang mở cùng cây nhận cập nhật khoảng mỗi 15 giây.
5. Nhấn **E** hoặc bấm **Ông già Noel đang bay trên trời** để hóa thân và lái xe trượt tuyết. Thanh nút gọn phía dưới có **Góc nhìn** (mở lựa chọn camera), **Ném quà**, **Hạ cánh**, **Trang phục** và **Lái xe** (mở nút cảm ứng). Các bảng chọn mặc định đóng; hướng dẫn phím nằm trong **?**. Hạ cánh để đi bộ trong hình dạng Ông già Noel; Trang phục để trở lại chính mình.
6. Nút **?** ở góc phải mở hướng dẫn ngắn. Không còn các bảng hướng dẫn lớn che quảng trường.

Tên, bộ đồ và điểm giao quà được nhớ bằng `localStorage` trên cùng trình duyệt và địa chỉ website. Mở lại web sẽ bắt đầu ở quảng trường. Xóa dữ liệu website, đổi trình duyệt hoặc đổi địa chỉ sẽ mất dữ liệu thiết bị; lời chúc đã gửi vẫn ở backend. Di chuyển và điểm giao quà hiện là chế độ một người, chưa đồng bộ giữa thiết bị.

### Cây riêng đã tạo trước đây

Link `?tree=...` vẫn mở đúng cây riêng. Trong **? → Cây riêng của bạn** có thể mở cây cũ, tạo cây riêng hoặc khôi phục bằng mã quản lý. Trước ngày hẹn, cả chủ cây cũng chưa đọc được nội dung; sau ngày hẹn chỉ chủ cây đọc được. Cây chung ở quảng trường không thay đổi quyền riêng tư này.

Mã quản lý được lưu trên thiết bị. Giữ mã trong **Chia sẻ cây → Mã quản lý riêng của bạn** để khôi phục trên máy khác; link công khai không chứa mã này. Địa chỉ gốc luôn mở cây chung, còn link cây riêng được ưu tiên khi có trong URL.

### Chia sẻ cho máy khác

Link `localhost` chỉ dùng trên máy đang chạy dự án. Nếu cùng Wi-Fi/LAN, mở website bằng IP của máy chủ, ví dụ `http://192.168.1.10:5500`, rồi sao chép link cây từ địa chỉ đó. Máy nhận cần truy cập được cả cổng 5500 và 8000.

Để chia sẻ qua Internet, đưa cả frontend và backend lên hosting bằng Dockerfile ở thư mục gốc. Bản này phục vụ web và `/api` tại cùng địa chỉ HTTPS. Chế độ phát triển với frontend ở cổng 5500 / 5501 vẫn gọi API ở cổng 8000. Khi dùng địa chỉ API khác, đặt URL đầy đủ trong thẻ sau ở `frontend/index.html`, ví dụ:

```html
<meta name="api-base" content="https://api.example.com/api" />
```

## Địa chỉ truy cập

- Website: [http://localhost:5500](http://localhost:5500)
- Tài liệu và thử API: [http://localhost:8000/docs](http://localhost:8000/docs)
- Kiểm tra backend: [http://localhost:8000/api/health](http://localhost:8000/api/health)

Frontend cần Internet để tải Three.js, Tailwind và font chữ qua CDN.

## Bản đóng gói để deploy

### Cloudflare Pages + D1

Repo chính thức: [phamtienchieu87-pixel/Noel-noem](https://github.com/phamtienchieu87-pixel/Noel-noem).

Bản Cloudflare phục vụ cả giao diện và API tại cùng địa chỉ HTTPS, không cần máy cá nhân hoặc Docker chạy. `cloudflare/build-pages.mjs` đóng gói giao diện và API thành Pages Functions; `cloudflare/api.js` dùng D1 để lưu cây và lời chúc. Python/FastAPI vẫn dùng được khi chạy local.

Cấu hình Pages tại `cloudflare/pages/wrangler.jsonc`, tên dự án là `noel`, địa chỉ do Cloudflare cấp là `noel-19i.pages.dev`. Cơ sở dữ liệu vẫn là `noel-noem`, binding D1 là `DB`, giữ nguyên cây và lời chúc từ bản Workers. Sau khi clone repo:

```powershell
npm ci
npx wrangler login
npm run db:migrate
npm run deploy:pages
```

Không gửi token Cloudflare trong chat hoặc commit vào Git. Wrangler tự dùng phiên đăng nhập trên máy. Cơ sở dữ liệu D1 được giữ qua các lần deploy. Các file SQL đã áp dụng trong `cloudflare/migrations` không được sửa hay xóa; thêm file mới cho thay đổi tiếp theo.

Workflow `.github/workflows/deploy-pages.yml` chạy khi push lên `main`, hoặc bấm **Run workflow** trong tab Actions của GitHub. Nó cài thư viện, chạy kiểm thử frontend và cả hai API, đóng gói, áp dụng các migration D1 còn thiếu rồi deploy lên **noel-19i.pages.dev**. Các lần chạy được xếp thứ tự để bản cũ không ghi đè bản mới.

Repository secret **CLOUDFLARE_API_TOKEN** đã được thiết lập cho tự deploy. Sau khi sửa code, chỉ cần push lên `main`; theo dõi kết quả tại [GitHub Actions](https://github.com/phamtienchieu87-pixel/Noel-noem/actions/workflows/deploy-pages.yml).

Khi cần thay hoặc thu hồi quyền, quản lý token **Noel GitHub Actions** trên Cloudflare và cập nhật secret tại **GitHub → Noel-noem → Settings → Secrets and variables → Actions**. Token có quyền **Account / Cloudflare Pages / Edit** và **Account / D1 / Edit**, giới hạn trong tài khoản Cloudflare chứa dự án. Account ID đã được cấu hình trong workflow; không cần thêm secret cho nó. Không dùng token đăng nhập OAuth của Wrangler làm token CI. Nếu thiếu hoặc thu hồi token, bước deploy sẽ báo lỗi và website đang chạy vẫn được giữ nguyên.

Có thể deploy thủ công bằng `npm run deploy:pages`; lệnh tự đóng gói vào `dist-pages` trước khi xuất bản. Cấu hình Workers cũ tại `wrangler.jsonc` và lệnh `npm run deploy:cloudflare` vẫn được giữ, nhưng không cập nhật địa chỉ Pages phía trên.

Chạy thử Cloudflare local:

```powershell
npx wrangler d1 migrations apply DB --local
npm run dev:cloudflare
```

Kiểm thử cả API Python và API Cloudflare bằng cùng bộ kiểm thử:

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s backend/tests -v
npm test
```

Dữ liệu Cloudflare D1 và dữ liệu Docker/local độc lập. Bộ đồ, tên và tiến độ trên trình duyệt được lưu riêng theo địa chỉ website.

### Docker tự quản lý

Dockerfile tại thư mục gốc đóng gói cả web và API. Không cần build bằng npm. Ứng dụng nghe cổng `PORT` do hosting cấp, mặc định 8080; đường dẫn kiểm tra là `/api/health`.

Chạy trên máy bằng một container:

```powershell
docker build -t noel-town:latest .
docker run -d --name noel-town --restart unless-stopped -p 127.0.0.1:8080:8080 --mount type=volume,source=noel-town-data,target=/data noel-town:latest
```

Mở [http://localhost:8080](http://localhost:8080). Những lần sau dùng `docker start noel-town`; dừng bằng `docker stop noel-town`.

Khi deploy lên hosting, gắn ổ lưu trữ lâu dài tại `/data`; `TREE_DATABASE_PATH` mặc định là `/data/trees.sqlite3`. Giữ ổ này khi thay container để giữ cây và lời chúc. Bộ dữ liệu local cũ nằm trong volume `noel-data`, còn lệnh trên tạo bộ dữ liệu riêng `noel-town-data`. Tên và trang phục lưu trên trình duyệt sẽ riêng cho từng địa chỉ web.

## Chạy hai server bằng Docker (tùy chọn)

Cần cài Docker Desktop và dùng Linux containers. Cách dưới đây chạy riêng frontend và backend để tiện phát triển; bản deploy một container dùng Dockerfile ở phần trên.

### 1. Khởi động và kết nối Docker

Nếu Docker Desktop chưa chạy:

```powershell
docker desktop start
```

Đợi Docker Desktop khởi động xong, rồi chọn engine và kiểm tra kết nối:

```powershell
docker context use desktop-linux
docker version
docker info
```

Kết nối thành công khi `docker version` hiện cả **Client** và **Server**. Xem trạng thái ứng dụng Docker Desktop bằng:

```powershell
docker desktop status
```

### 2. Tạo container lần đầu

Kiểm tra các container đã có:

```powershell
docker ps -a
```

Nếu đã có `noel-frontend` và `noel-backend`, chuyển sang bước 3; không chạy lại lệnh tạo container. Dừng các server Python đang chạy ngoài Docker bằng **Ctrl+C** trong Terminal tương ứng để giải phóng cổng 5500 và 8000.

Tạo và chạy frontend:

```powershell
docker run -d --name noel-frontend -p 5500:5500 --mount "type=bind,source=$($PWD.Path)\frontend,target=/app,readonly" -w /app python:3.10-slim python -m http.server 5500 --bind 0.0.0.0
```

Tạo và chạy backend:

```powershell
docker run -d --name noel-backend -p 8000:8000 --mount "type=bind,source=$($PWD.Path)\backend,target=/app,readonly" --mount "type=volume,source=noel-data,target=/data" -e TREE_DATABASE_PATH=/data/trees.sqlite3 -w /app python:3.10-slim sh -c "pip install -r requirements.txt && exec python -m uvicorn main:app --host 0.0.0.0 --port 8000"
```

Lần đầu Docker cần tải image và backend cần cài thư viện. Theo dõi đến khi thấy `Application startup complete`:

```powershell
docker logs -f noel-backend
```

Nhấn **Ctrl+C** để thoát chế độ xem log; container vẫn tiếp tục chạy. Sau đó mở các địa chỉ ở đầu README.

### 3. Các lần chạy tiếp theo

Sau khi Docker Desktop đã chạy, khởi động hai container đã tạo:

```powershell
docker start noel-frontend noel-backend
```

Khởi động lại hai container:

```powershell
docker restart noel-frontend noel-backend
```

Dừng hai container:

```powershell
docker stop noel-frontend noel-backend
```

Nếu cần khởi động lại toàn bộ Docker Desktop, dùng `docker desktop restart`. Sau đó kiểm tra bằng `docker ps -a` và chạy `docker start noel-frontend noel-backend` nếu hai container đang dừng.

### 4. Kiểm tra và xem log

```powershell
docker ps -a
docker logs --tail 50 noel-frontend
docker logs --tail 50 noel-backend
Invoke-RestMethod http://localhost:8000/api/health
```

API hoạt động khi trả về `status: ok` và `service: christmas-tree-3d-backend`.

Backend mới còn trả `storage: sqlite`. Cây và lời nhắn nằm trong volume **`noel-data`**, tại `/data/trees.sqlite3` trong container. Restart container không làm mất chúng. Giữ volume này khi thay hoặc tạo lại container; không dùng volume khác nếu muốn tiếp tục dữ liệu cũ.

Các container tên `noel-backend-before-trees-*` là bản cũ được giữ để dự phòng, không cần chạy cùng backend mới.

Các thư mục mã nguồn được gắn vào container ở chế độ chỉ đọc. Bạn vẫn sửa file trên Windows bình thường:

- Sửa frontend: lưu file rồi nhấn **Ctrl+F5** trên trình duyệt; không cần restart container.
- Sửa backend hoặc `requirements.txt`: chạy `docker restart noel-backend`, rồi xem log để xác nhận khởi động xong. Lệnh khởi động backend sẽ kiểm tra/cài lại các thư viện cần thiết.

### 5. Một số lỗi thường gặp

- **Không kết nối được Docker API / không tìm thấy named pipe:** mở Docker Desktop, đợi engine chạy rồi kiểm tra lại context và `docker version` theo bước 1.
- **Tên container đã tồn tại:** dùng `docker ps -a` để xem, rồi dùng `docker start` hoặc `docker restart` theo bước 3.
- **Cổng 5500 hoặc 8000 đang được sử dụng:** kiểm tra `docker ps` và các Terminal đang chạy server; dừng server trùng cổng trước khi chạy lại.
- **Backend vừa chạy nhưng chưa truy cập được:** xem `docker logs -f noel-backend`; có thể container vẫn đang cài thư viện hoặc đang báo lỗi khởi động.

## Chạy trực tiếp bằng Python

Chọn cách này khi không chạy dự án bằng Docker, để tránh trùng cổng. Cần Python 3.10.

### Cài thư viện backend lần đầu

```powershell
py -3.10 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
```

### Chạy frontend và backend

Mở hai Terminal tại thư mục gốc dự án. Terminal thứ nhất chạy frontend:

```powershell
py -3.10 -m http.server 5500 --directory frontend
```

Terminal thứ hai chạy backend:

```powershell
.\.venv\Scripts\python.exe -m uvicorn main:app --app-dir backend --reload --port 8000
```

Giữ hai Terminal mở khi sử dụng; nhấn **Ctrl+C** trong từng Terminal để dừng server.

## Điều khiển

- **Đi bộ:** WASD, mũi tên hoặc cần tròn. Giữ Shift để chạy, Space để nhảy, giữ C để ngồi thấp. Trên màn hình cảm ứng, chạm Nhảy hoặc giữ Ngồi. Dùng I/J/K/L hoặc kéo để nhìn quanh, cuộn hoặc chụm để phóng to thu nhỏ.
- **Tham quan:** các nút Quảng trường / Tới hồ / Công viên để đi nhanh. Thị trấn có 106 nhà, hồ với cầu gỗ và công viên. Nhà, cột đèn và mặt hồ có va chạm.
- **Bay khi là Ông già Noel:** E để lên xe hoặc hạ cánh. W/S lên xuống, A/D rẽ, Space tăng tốc. Phím 1 / 3 đổi góc nhìn, I/J/K/L nhìn quanh. Trên điện thoại, mở Lái xe để kéo cần tròn và giữ Tăng tốc. Tự do / Esc trở về ngắm cây.
- **Giao quà:** chỉ Ông già Noel dùng F hoặc Ném quà. Hướng về ống khói trong tầm để được hỗ trợ quỹ đạo. Mỗi nhà tính điểm một lần khi quà đi qua ống khói, tối đa 106/106.

## Cấu trúc thư mục

- `frontend/index.html`: giao diện chính, nút chọn camera và điều khiển.
- `frontend/css/style.css`: định dạng giao diện.
- `frontend/js/scene3d.js`: cảnh Three.js, cây thông, làng tuyết và chuyển động.
- `frontend/js/santa-sleigh.js`: mô hình Ông già Noel, xe trượt tuyết và tuần lộc.
- `frontend/js/sleigh-camera.js`: ba chế độ camera.
- `frontend/js/flight-input.js`: bàn phím, chuột, cảm ứng và các nút điều khiển bay.
- `frontend/js/tree-app.js`: giao diện tạo cây, chia sẻ, gửi và đọc lời chúc, khôi phục cây.
- `frontend/js/tree-client.js`: gọi API và tạo link công khai.
- `frontend/js/wish-ornaments.js`: đồ trang trí 3D gắn với từng lời chúc.
- `frontend/js/winter-cottages.js`: ba kiểu nhà, vật liệu vân gỗ/đá/ngói, cửa có chiều sâu và mái tuyết.
- `frontend/js/winter-town.js`: bố trí thị trấn, đường đi, cây thông và đèn trước nhà, va chạm khi đi bộ.
- `frontend/js/town-player.js`: tạo nhân vật, di chuyển, camera đi bộ và lưu tiến độ trên thiết bị.
- `frontend/js/gift-delivery.js`: chọn mục tiêu, quỹ đạo ném, phát hiện quà trúng ống khói và hiệu ứng.
- `frontend/js/humanoid.js`: mô hình người có khớp và động tác đi/chạy, ngồi, ném quà.
- `frontend/js/camera-grounding.js`: giữ camera trên mặt đất khi ngước nhìn bầu trời.
- `frontend/css/town-game.css`: hộp thoại nhân vật và bảng điều khiển thị trấn.
- `frontend/css/tree-app.css`: giao diện cây cá nhân và các hộp thoại.
- `backend/main.py`: API quản lý cây thông và lời chúc khóa theo thời gian.
- `backend/requirements.txt`: thư viện Python cần thiết.
- `backend/tests/test_trees.py`: kiểm thử API, quyền đọc thư, gửi đồng thời và lưu trữ.

## Lưu trữ và kiểm thử

Backend dùng SQLite, không cần cài thêm dịch vụ cơ sở dữ liệu. Khi chạy Python trực tiếp, dữ liệu mặc định ở `backend/data/trees.sqlite3`; có thể đổi bằng biến môi trường `TREE_DATABASE_PATH`. Thư mục dữ liệu được loại khỏi Git trong `.gitignore`.

Chạy kiểm thử bằng môi trường Python đã cài thư viện:

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s backend/tests -v
```

Bộ kiểm thử dùng cơ sở dữ liệu và API tạm riêng, không ghi vào cây/lời chúc đang sử dụng.

Kiểm thử phần thị trấn bằng Node.js (thư viện npm chỉ phục vụ kiểm thử, website vẫn chạy tĩnh như trên):

```powershell
npm ci
npm test
```

Bao gồm bố trí nhà/cây/đèn, va chạm, quỹ đạo và tính điểm ném quà, trang phục và trạng thái hóa thân, khôi phục vị trí và xử lý dữ liệu thiết bị không hợp lệ.

Các kiểm thử còn kiểm tra động tác giữ/thả quà ở bàn tay, camera ngước trời không lọt dưới đất, bờ hồ/cầu gỗ và di chuyển nhanh giữa các điểm tham quan. Hình học tĩnh được gộp theo vật liệu và khu phố; các nhà giữ vùng va chạm riêng.
