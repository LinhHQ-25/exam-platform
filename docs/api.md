# Quy ước API

Mọi đường dẫn bắt đầu bằng `/api` và theo cùng một bộ quy ước. `tests/test_contract.py` kiểm từng đường dẫn, nên thêm một đường dẫn lệch chuẩn thì kiểm thử báo lỗi. Mô tả đầy đủ ở [openapi.json](openapi.json), hoặc `/api/docs` khi chạy trên máy.

## Dữ liệu vào

- JSON, tên trường `chữ_thường_gạch_dưới`. Tệp gửi bằng `multipart/form-data`. Hai nhóm đường dẫn không cần đăng nhập mà dùng vé trong cookie: `/api/join/{code}` cho từng phòng kiểm tra nhanh, `/api/photo-links/{attempt}/{question}` cho điện thoại chụp bài viết tay của một câu. Riêng đăng nhập nhận biểu mẫu theo OAuth 2.0.
- Trường không có trong mô tả thì bị từ chối, không lặng lẽ bỏ qua.
- Mã số từ 1 đến 2.147.483.647. Văn bản có giới hạn độ dài và không chứa ký tự NUL. JSON tối đa 1 MB, ảnh bài viết tay 4 MB, tệp khác tối đa 20 MB.
- Thời gian theo ISO 8601 có múi giờ, máy chủ luôn trả về UTC.
- Quy tắc nghiệp vụ (giờ đóng sau giờ mở, điểm không quá điểm tối đa của câu, chỉ sửa khi bài chưa nộp...) kiểm ở máy chủ, và những quy tắc quan trọng nhất còn được đặt thành ràng buộc trong database.

## Dữ liệu ra

| Trường hợp | Mã | Nội dung |
| --- | --- | --- |
| Đọc, sửa | 200 | Đối tượng |
| Tạo mới | 201 | Đối tượng vừa tạo |
| Xoá, thao tác không cần trả gì | 204 | Rỗng |
| Danh sách | 200 | `{"items": [...], "total": 120}` |

Danh sách có thể dài (câu hỏi, đề, bài giao, phúc khảo) nhận `offset` và `limit`, mặc định 50, nhiều nhất 500. Điểm số trả về dạng chuỗi thập phân (`"7.25"`) để không sai số làm tròn.

## Lỗi

Theo RFC 9457, `Content-Type: application/problem+json`:

```json
{
  "type": "about:blank",
  "title": "Dữ liệu chưa hợp lệ",
  "status": 422,
  "detail": "Kiểm tra lại các ô được đánh dấu.",
  "code": "invalid_input",
  "errors": [{ "field": "name", "message": "Cần ít nhất 1 ký tự." }],
  "request_id": "9f2c1a7be034"
}
```

`detail` là câu để hiện cho người dùng, `code` là mã cố định cho chương trình, `request_id` trùng với header `X-Request-ID` và nhật ký máy chủ.

| Mã | `code` | Khi nào |
| --- | --- | --- |
| 400 | `wrong_code` | Mã trong thư sai hoặc hết hạn |
| 401 | `unauthenticated` | Chưa đăng nhập hoặc phiên hết hạn |
| 401 | `second_factor_required`, `second_factor_wrong` | Đăng nhập thiếu hoặc sai mã xác thực hai lớp (trường `otp`) |
| 403 | `forbidden` | Đúng người nhưng sai vai trò, hoặc yêu cầu đến từ trang khác |
| 403 | `email_unverified` | Đúng mật khẩu nhưng chưa nhập mã đăng ký |
| 404 | `not_found` | Không có, hoặc có nhưng không phải của bạn |
| 409 | `conflict` | Trạng thái hiện tại không cho phép, ví dụ bài đã nộp |
| 409 | `registration_replaced` | Có người đăng ký lại bằng email này trong lúc chờ mã |
| 413 | `too_large` | Nội dung quá lớn |
| 422 | `invalid_input` | Dữ liệu sai, `errors` chỉ ra từng chỗ |
| 429 | `too_many_requests` | Gọi quá nhanh, chờ theo `Retry-After` |
| 503 | `overloaded` | Máy chủ đang bận, chờ theo `Retry-After` rồi gửi lại |

## Đăng ký và quên mật khẩu

```
POST /api/auth/register         → {..., "needs_code": true}   khi máy chủ có gửi thư
POST /api/auth/verify-email     {email, code, password}
POST /api/auth/resend-code      {email}

POST /api/auth/forgot-password  {email}                       luôn trả 204
POST /api/auth/reset-password   {email, code, new_password}
```

## Công thức và hình trong câu hỏi

Phần chữ của câu hỏi, phương án, lời giải và barem nhận công thức LaTeX giữa hai dấu `$`, ví dụ `$x^2 - 5x + 6 = 0$`. Dấu `$` đứng một mình vẫn hiện như chữ thường. Hình tải lên trước ở `POST /api/pictures`, rồi gửi mã hình trong trường `images` của câu hỏi, nhiều nhất 6 hình mỗi câu.

## Ảnh bài viết tay

```
POST   /api/attempts/{bài}/answers/{câu}/photo-link     mã cho điện thoại, sống 15 phút
POST   /api/photo-links                {token}          đổi mã lấy cookie của đúng câu đó
PUT    /api/photo-links/{bài}/{câu}/photos/{mã ảnh}     gửi ảnh từ điện thoại
PUT    /api/attempts/{bài}/answers/{câu}/photos/{mã ảnh} gửi ảnh từ máy đang làm bài
```

Mã ảnh là chuỗi ngẫu nhiên do trình duyệt đặt trước khi gửi. Gửi lại cùng một mã thì ghi đè đúng ảnh đó, nên mạng chập chờn không sinh ra ảnh trùng.

## Đồng bộ với giao diện

`python -m app.contract` sinh `docs/openapi.json` và `frontend/src/api-types.ts` từ mã nguồn máy chủ. Giao diện dùng các kiểu này, nên máy chủ đổi một trường thì `npm run build` báo lỗi ngay ở chỗ dùng trường đó.
