# ESP — Ôn tập Tiếng Anh chuyên ngành

Web ôn tập Tiếng Anh chuyên ngành (English for IT), chạy local trên máy của bạn.
Không cần cài đặt gì ngoài Python 3. Không build step, chỉ HTML + CSS + JS thuần.

## Chạy local

```bash
cd esp-review
python3 -m http.server 8000
```

Mở trình duyệt: http://localhost:8000

## Có gì trong web

Giao diện pastel hồng/trắng, bo góc lớn (22px), card gradient hồng → tím/xanh,
nút pill, bóng mềm. Có chế độ sáng/tối (xem dưới).

### Lớp học — 12 Topic (theo giáo trình)

1. Computer Types
2. Computer Components
3. Storage and Memory
4. Input/Output Devices
5. Peripherals
6. Introduction to Software
7. Operating Systems
8. Software Application
9. Programming Language
10. Networking
11. The Internet
12. IT Careers

Mỗi topic là một bài học với hai phần:

- **Từ vựng — flashcard kiểu Quizlet**: một thẻ một từ, bấm để lật.
  Mặt trước: từ tiếng Anh. Mặt sau: nghĩa tiếng Việt + giải nghĩa tiếng Anh + ví dụ.
  Có nút Trước / Sau, Xáo trộn, tiến độ "x / n" trong topic, nút "Đã thuộc" cho từng từ,
  kèm lọc "Tất cả / Chưa thuộc". Tiến độ "Đã thuộc" lưu trong trình duyệt.
- **Bài tập**: bài tập trong giáo trình của topic đó (trắc nghiệm bấm chọn, chấm đúng/sai ngay;
  câu hỏi mở có nút "Xem đáp án"). Cả 12 topic đều có bài tập.

### Lớp ôn thi — Final Test EIT (45 điểm, đúng form đề)

- **Q1 Vocabulary** (10 điểm): giải nghĩa 5 thuật ngữ + ví dụ, xem đáp án mẫu, tự chấm.
- **Q2 Reading** (10 điểm): bài đọc "Computers Make the World Smaller and Smarter" + 12 câu hỏi,
  xem đáp án mẫu, tự chấm.
- **Q3 Grammar** (17 điểm): điền 9 chỗ trống (chấm tự động) + 8 câu mô tả chức năng
  bằng động từ enabling (enable / allow / let …).
- **Q4 Speaking & Writing** (8 điểm): đặt câu hỏi cho từ gạch chân + trả lời,
  xem đáp án mẫu, tự chấm.

### Đề luyện tổng hợp (trộn theo form Final Test)

Nút **"Tạo đề mới"** sinh một đề mới toanh, trộn từ cả 12 topic và bài tập trong giáo trình,
đúng form Final Test (thường 45 điểm):

- **Q1 Vocabulary**: 5 từ lấy từ 5 topic khác nhau, không trùng từ trong một đề.
  Mỗi câu có tag ghi topic nguồn. Đáp án mẫu = giải nghĩa tiếng Anh + ví dụ + nghĩa tiếng Việt.
- **Q2 Reading**: 1 bài đọc chính trong giáo trình (1 trong 12 topic) + toàn bộ câu hỏi đọc hiểu
  của bài đó (7–8 câu) kèm đáp án mẫu viết từ chính đoạn văn.
- **Q3 Grammar**: 9 chỗ trống ngữ pháp lấy từ các bài tập ngữ pháp trong giáo trình
  (trộn nhiều topic, chấm tự động, chấp nhận đáp án thay thế như "don't need to / don't have to")
  + 8 câu mô tả chức năng (ưu tiên câu có động từ enabling).
- **Q4 Speaking & Writing**: 1 đoạn văn ngắn (1 trong 5 context) với các cụm gạch chân,
  đặt câu hỏi cho từng cụm + trả lời, kèm đáp án mẫu.

Nút **"Làm đề khác"** tạo đề mới (hỏi xác nhận nếu đề hiện tại đang làm dở),
nút **"Làm lại"** làm lại đúng đề đó. Đề đang làm + bài làm được lưu trong trình duyệt,
refresh trang không mất.

### Lịch sử làm bài

Bấm **"Nộp bài & lưu lịch sử"** ở bất kỳ đề nào (Final Test EIT hoặc đề luyện tổng hợp)
để lưu một lần nộp gồm: ngày giờ nộp, loại đề, điểm số (điểm / tổng điểm, số câu đúng / tổng số câu)
và từng câu hỏi kèm câu trả lời của bạn, đáp án mẫu và kết quả từng câu.
Xem lại ở mục **"Lịch sử làm bài"** (thẻ ở trang chủ) — bấm vào một lần nộp để xem lại toàn bộ bài.
Tối đa 50 lần nộp gần nhất được giữ lại.

### Chấm điểm

- **Ngữ pháp điền từ (Q3.1)**: chấm tự động theo quy tắc (so khớp đáp án, không phân biệt hoa/thường).
- **Câu mở (Q1, Q2, Q3.2, Q4)**: chấm bằng AI Gemini theo nghĩa
  (Đúng / Đúng một phần / Sai + nhận xét ngắn bằng tiếng Việt) — xem mục Chấm AI dưới.
  Nếu không dùng AI thì tự chấm Đúng/Sai ở từng câu. Tự chấm (nếu có) được ưu tiên hơn điểm AI.
- **Bảng điểm** ở đầu mỗi đề hiện: điểm đã đạt / tổng điểm, số câu đúng / tổng số câu, số câu đã làm.

### Chấm bằng AI (Gemini) + chatbot "Hỏi về đáp án"

- Nút **"Chấm bằng AI"** ở mỗi đề: gửi các câu mở đã viết đáp án cho Gemini
  (model `gemini-2.0-flash`) để chấm theo nghĩa, trả về từng câu: Đúng / Đúng một phần / Sai
  kèm nhận xét ngắn. Kết quả AI lưu lại cùng bài làm.
- Ô chat **"Hỏi về đáp án"** ở cuối trang ôn thi: hỏi vì sao một đáp án đúng/sai,
  Gemini giải thích dựa trên đề thi và đáp án mẫu (không bịa ngoài tài liệu).

#### Cách cung cấp API key Gemini (key không bao giờ bị commit)

Key **không** lưu trong repo và **không** hard-code trong code. Có hai cách:

1. Nhập key trong web: mở lớp ôn thi → mục "Cài đặt chấm AI (Gemini)" → dán key → Lưu key.
   Key chỉ lưu trong localStorage của trình duyệt (có thể xóa bằng nút "Xóa key").
2. Tạo file `config.local.js` cạnh `index.html` với nội dung:
   ```js
   window.GEMINI_API_KEY = 'KEY_CUA_BAN';
   ```
   File này đã có trong `.gitignore` nên không bao giờ bị commit.

Lấy key miễn phí tại [Google AI Studio](https://aistudio.google.com/apikey).
Nếu chưa có key hoặc gọi API lỗi, web hiện thông báo rõ ràng và tự động dùng lại
tự chấm Đúng/Sai ở từng câu — mọi tính năng khác vẫn chạy bình thường.

### Giao diện sáng/tối

Nút 🌙/☀️ ở góc trên bên phải. Lựa chọn được lưu trong trình duyệt;
mặc định theo chế độ của hệ thống. Dark mode giữ nguyên bố cục, bo góc và card gradient,
chỉ đổi sang tông tối dịu hơn.

## Dữ liệu

- `data/vocab.json` — 356 từ vựng, 12 topic (từ + giải nghĩa tiếng Anh + ví dụ).
- `data/vi-gloss.json` — nghĩa tiếng Việt cho 356 từ.
- `data/topic-exercises.json` — 65 bài tập từng topic trích từ giáo trình.
- `data/exam.json` — đề Final Test EIT + đáp án mẫu.
- `data/mock-pool.json` — nguồn trộn đề luyện: 12 bài đọc chính trong giáo trình
  + 91 câu hỏi đọc hiểu có đáp án mẫu, 65 bài ngữ pháp (84 chỗ trống),
  109 câu mô tả chức năng, 5 context đặt câu hỏi (24 câu).

Tiến độ học ("Đã thuộc"), bài làm thi thử, đề luyện đang làm và lịch sử nộp bài
lưu trong localStorage của trình duyệt (các key `esp-learned`, `esp-exam`, `esp-mock`,
`esp-history`, `esp-theme`, `esp-gemini-key`), nên refresh trang không mất.
Nút "Làm lại" trong lớp ôn thi sẽ xóa bài làm của đề đó.

## Quy trình làm việc với repo

- Tính năng mới làm trên **branch riêng** (vd `feature/mixed-exam-ai-grading`),
  commit rồi push branch lên origin.
- **Không** commit trực tiếp lên `main`, **không** tự merge vào `main` —
  Mie sẽ xem lại và merge.
- Mỗi khi tính năng thay đổi, **cập nhật README này trong cùng commit đó**
  để README luôn khớp với tính năng thực tế của app.

## Kiểm thử (QA checklist)

Trước khi merge, kiểm tra README khớp với app thật:

- [ ] Chạy `python3 -m http.server 8000`, mở http://localhost:8000 — trang chủ hiện 3 thẻ.
- [ ] Mở 1 topic: flashcard lật được, Trước/Sau/Xáo trộn chạy, tiến độ "x / n" đúng,
  "Đã thuộc" lưu được; tab Bài tập hiện đủ bài của topic đó (cả 12 topic).
- [ ] Lớp ôn thi: Final Test EIT đủ Q1–Q4, điền từ chấm tự động, tự chấm Đúng/Sai chạy.
- [ ] Đề luyện tổng hợp: "Tạo đề mới" ra đề đúng form Q1–Q4; Q1 5 từ từ 5 topic khác nhau,
  không trùng từ; Q2 có bài đọc + câu hỏi; Q3 có 9 chỗ trống + 8 câu enabling;
  Q4 có đoạn văn gạch chân; "Làm đề khác" / "Làm lại" chạy; refresh không mất đề.
- [ ] Nộp bài lưu vào Lịch sử làm bài, bấm vào xem lại được từng câu + đáp án mẫu.
- [ ] Nút 🌙/☀️ đổi sáng/tối và nhớ lựa chọn sau khi tải lại trang.
- [ ] Chưa nhập key Gemini: bấm "Chấm bằng AI" hiện thông báo rõ ràng, tự chấm vẫn dùng được.
  Đã nhập key: chấm AI trả về Đúng / Đúng một phần / Sai + nhận xét; chatbot trả lời được.
- [ ] `git status` sạch, không có file nào chứa API key; `config.local.js` không nằm trong repo.
- [ ] `node --check app.js` không lỗi; tất cả file và `data/*.json` trả về 200 khi serve local.
