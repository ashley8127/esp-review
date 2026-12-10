# ESP Review — Test Report (living document)

Branch này (`chore/test-reports`) là nơi ghi lại kết quả test + tối ưu liên tục cho web ôn ESP.
Mỗi lần chạy test thì thêm một mục mới ở đầu file (mục mới nhất lên trên), không xóa mục cũ.
Không merge nhánh này vào `main` — chỉ dùng để lưu báo cáo và các fix nhỏ đã test.

## Cách chạy test

- **Serve + curl:** `python3 -m http.server 8123` trong thư mục repo, curl `/`, `index.html`,
  `styles.css`, `app.js` và cả 6 file `data/*.json` — đều phải trả 200
  (`config.local.js` 404 là bình thường vì file này chỉ có trên máy user, không có trong repo).
- **Syntax:** `node --check app.js`.
- **Flow harness (không cần trình duyệt):** `node ~/workspace/tools/esp-harness.js` — chạy `app.js`
  thật trong Node với một mini-DOM tự viết, đi qua toàn bộ flow của user:
  trang chủ → lớp 12 topic → lật flashcard → làm bài tập → Final Test EIT →
  tạo đề trộn → nộp bài → xem lịch sử → lớp ngữ pháp → đổi sáng/tối → fullscreen →
  hết giờ tự nộp. Harness đọc dữ liệu thật từ `data/*.json`.
- **Trình duyệt thật:** chưa có agent nào chạy được click-through bằng trình duyệt thật
  (subagent không dùng được live browser) — mục này vẫn cần người hoặc parent agent kiểm tra tay.

## Run #1 — 2026-12-11 ~06:55 +07

- **Nhánh/commit test:** `main` @ `cdda1ba` (merge feature/mixed-exam-ai-grading), sau đó rebase
  lên `main` @ `511423b` (đã gồm merge `fix/flashcard-header-key`).
- **Phạm vi:** serve/curl, `node --check`, kiểm tra dữ liệu JSON, flow harness 40 checks,
  đọc code `app.js`/`index.html`/`styles.css`, review hiệu năng + UX.
- **Kết quả harness:** 40/40 PASS (sau khi sửa 2 bug dưới). Trước khi sửa: 38/40.
- **Dữ liệu đã kiểm tra:** 356 từ/12 topic; `vi-gloss.json` phủ đủ 356 từ (0 thiếu);
  65 bài tập (5–7/topic); 38 bài ngữ pháp; Final Test đủ form (Q1 5, Q2 12, Q3 9 blanks + 8 enabling,
  Q4 8 — 42 câu / 45 điểm); mock-pool: 12 readings, 65 fill (84 gaps), 109 enabling, 5 context Q4;
  `buildMockExam` ổn định qua 50 seeds (luôn đủ 9 blanks, 8 enabling, Q1 5 từ/5 topic khác nhau).

### Kết quả theo tính năng

| # | Tính năng | Kết quả |
|---|---|---|
| 1 | Serve/curl tất cả trang + 6 file data | ✅ PASS — đều 200, `config.local.js` 404 như kỳ vọng |
| 2 | `node --check app.js` | ✅ PASS |
| 3 | Trang chủ 4 thẻ lớp học | ✅ PASS |
| 4 | Lớp 12 topic — đủ 12 topic | ✅ PASS |
| 5 | Flashcard 1 từ/lần, lật, Trước/Sau, Đã thuộc lưu localStorage | ✅ PASS |
| 6 | Bài tập từng topic (TF + MCQ chấm ngay) | ✅ PASS |
| 7 | Final Test EIT — start card, timer 60:00, 9 blanks, chấm ngữ pháp | ✅ PASS |
| 8 | Đề trộn đúng form Final Test (Q1 5 từ/5 topic, Q3 9 blanks + 8 enabling, 45 điểm) | ✅ PASS |
| 9 | Nộp bài → lưu lịch sử, xem lại chi tiết từng câu | ✅ PASS |
| 10 | Lớp Ngữ pháp — 12 chuyên đề, 38 bài | ✅ PASS |
| 11 | Sáng/tối (lưu localStorage, chống nháy khi tải) | ✅ PASS |
| 12 | Fullscreen | ✅ PASS (harness stub; chưa bấm thật trên trình duyệt) |
| 13 | Hết giờ tự nộp (cả khi đang ở trang thi lẫn khi quay lại sau) | ✅ PASS |
| 14 | Chấm AI không key → hiện thông báo, fallback tự chấm, không crash | ✅ PASS (chưa test live bằng key thật trong run này; parent đã test live `gemini-3.5-flash` ngày 2026-12-11 và chạy tốt) |
| 15 | `scoreExam` chấm đúng: làm đúng hết Final Test = 45/45 | ✅ PASS |
| 16 | Không có secret/API key trong repo | ✅ PASS — grep không thấy key thật; `config.local.js` đã có trong `.gitignore` |

### Bug tìm thấy và đã sửa (commit `fec8207` trên nhánh này)

1. **[Trung bình — đã sửa] Trang chủ kẹt chữ "Đang tải dữ liệu…" ở thẻ Lớp ôn thi + Lớp Ngữ pháp.**
   Nguyên nhân: route trang chủ chỉ tải `vocab.json`, còn `renderHome()` lại đọc `DATA.exam`
   và `grammarStats()` (cần `DATA.grammar` + `DATA.exercises`) nên hai thẻ này hiện
   "Đang tải dữ liệu…" mãi mãi. Sửa: sau khi vẽ trang chủ, tải ngầm thêm 3 file đó
   (`ensureData` đã dedupe request) rồi vẽ lại trang chủ nếu user vẫn đang ở trang chủ.
   `grammarStats()` cũng được tính 1 lần thay vì 2 lần trong `renderHome()`.
2. **[Trung bình — đã sửa] Đề hết 60 phút không tự nộp nếu user rời trang thi rồi quay lại.**
   Nguyên nhân: `tickTimers()` chỉ chạy khi có phần tử timer trên màn hình; rời trang thi
   thì không còn timer nên không ai nộp bài, `startedAt` cứ nằm đó. Sửa: thêm
   `autoSubmitExpiredExams()` và gọi trong `route()` mỗi khi vào `#exam` — đề nào đã quá
   60 phút thì tự nộp ngay và lưu lịch sử (đánh dấu "Hết giờ"), rồi chuyển sang xem lại bài.

### Ghi chú — nhánh `fix/flashcard-header-key`

- Nhánh này đã được merge vào `main` ở commit `511423b` (trước khi run #1 rebase):
  flashcard to hơn, header gọn hơn, `config.local.js` tải đồng bộ trước `app.js`
  (hết lỗi race khiến ô cài đặt hiện "chưa có key" dù key đã có sẵn trên máy user),
  phần cài đặt hiện key đã che (masked) thay vì ô trống. Không merge gì thêm ở đây.

### Hiệu năng (quan sát trong run #1)

- Lazy loading còn nguyên: trang chủ chỉ tải `vocab.json` lúc đầu (~82 KB); các file khác
  tải khi mở đúng trang, cache trong bộ nhớ; có thêm prefetch nền ở trang chủ (~40 KB:
  exam + grammar + exercises) để thẻ meta hiện đúng — đánh đổi nhỏ, chấp nhận được.
- Chấm AI gộp 1 call/đề (hoặc 1 call/chuyên đề ngữ pháp), không gọi từng câu.
- Autosave textarea debounce 400 ms; tự chấm/chấm ngữ pháp/chấm AI chỉ cập nhật tại chỗ,
  không vẽ lại toàn trang, giữ vị trí cuộn + con trỏ khi gõ.
- `setInterval(tickTimers, 1000)` quét DOM mỗi giây — nhẹ, không đáng kể.

### Follow-up (chưa làm)

- [ ] Click-through bằng trình duyệt thật (home → flashcard → đề trộn → nộp → lịch sử) — cần người/parent agent.
- [ ] Test live chấm AI + chatbot bằng key thật trên bản build mới nhất (đã test live model `gemini-3.5-flash` ngày 2026-12-11 trước khi merge, chưa test lại sau commit `fec8207` — nhưng commit này không động vào code gọi Gemini).
- [ ] Đề trộn Q2 có 7–8 câu (đề thật 12), Q4 có 4–8 câu (đề thật 8) — cùng cấu trúc 4 phần/45 điểm nhưng ít câu hơn; muốn giống hệt thì cần thêm dữ liệu reading/Q4 vào `mock-pool.json`.
- [ ] `submitExam` khi hết giờ mà user không ở trang `#exam` thì không chuyển sang trang lịch sử (chỉ lưu) — hành vi hiện tại chấp nhận được, ghi lại để theo dõi.
