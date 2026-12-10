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

- **Lớp học — 12 Topic** (theo giáo trình):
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
  - **Từ vựng**: thẻ từ — bấm để xem nghĩa tiếng Việt, giải nghĩa tiếng Anh và ví dụ. Nút "Đã thuộc" để đánh dấu, có thanh tiến độ và lọc "Chưa thuộc".
  - **Bài tập**: bài tập trong giáo trình, trắc nghiệm bấm chọn có chấm đúng/sai ngay, câu hỏi mở có nút xem đáp án.
- **Lớp ôn thi — Final Test EIT** (45 điểm, đúng form đề):
  - Q1 Vocabulary: giải nghĩa 5 thuật ngữ + ví dụ, xem đáp án mẫu, tự chấm.
  - Q2 Reading: bài đọc "Computers Make the World Smaller and Smarter" + 12 câu hỏi, xem đáp án mẫu, tự chấm.
  - Q3 Grammar: điền 9 chỗ trống (chấm tự động) + 8 câu dùng động từ enabling.
  - Q4 Speaking & Writing: đặt câu hỏi cho từ gạch chân + trả lời, xem đáp án mẫu, tự chấm.

## Dữ liệu

- `data/vocab.json` — 356 từ vựng, 12 topic (từ + giải nghĩa tiếng Anh + ví dụ).
- `data/vi-gloss.json` — nghĩa tiếng Việt cho 356 từ.
- `data/topic-exercises.json` — bài tập từng topic trích từ giáo trình.
- `data/exam.json` — đề Final Test EIT + đáp án mẫu.

Tiến độ học ("Đã thuộc") và bài làm thi thử lưu trong localStorage của trình duyệt,
nên refresh trang không mất. Nút "Làm lại" trong lớp ôn thi sẽ xóa bài làm.
