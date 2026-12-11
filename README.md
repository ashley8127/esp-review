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

### Bảng điều khiển (Dashboard) — trang chủ

Ở đầu trang chủ, phía trên các thẻ lớp học:

- **Thống kê tổng quan**: từ đã thuộc (x/356 + % từ vựng, kèm tiến độ ngữ pháp),
  số đề đã làm (Final Test / đề trộn), điểm trung bình, điểm cao nhất.
- **Hoạt động 7 ngày qua**: biểu đồ cột số đề làm mỗi ngày + streak (số ngày liên tiếp
  làm đề, tính từ hôm nay, hoặc từ hôm qua nếu hôm nay chưa làm).
- **Xu hướng điểm số**: biểu đồ cột điểm (%) của 8 lần nộp gần nhất.
- **Tiến độ từ vựng theo topic**: 12 hàng, mỗi hàng một topic với thanh tiến độ
  và số từ đã thuộc — bấm vào hàng để mở flashcard của topic đó.
- **Phân tích điểm mạnh / điểm yếu**: tính từ lịch sử làm bài + bài tập ngữ pháp,
  theo từng dạng câu — Từ vựng Q1, Đọc hiểu Q2, Điền từ Q3.1, Mô tả chức năng Q3.2,
  Đặt câu hỏi & trả lời Q4, và Ngữ pháp từng topic. Câu đúng = 1, đúng một phần = 0.5,
  câu chưa làm không tính vào mẫu số. Top 3 mạnh nhất và top 3 yếu nhất (không trùng nhau)
  hiện kèm tỉ lệ đúng và số câu đã làm; mỗi điểm yếu có gợi ý ôn lại và nút mở đúng
  lớp/topic cần ôn. Bài tập True/False trong Lớp Ngữ pháp không được lưu lại nên chưa
  tính vào tỉ lệ ngữ pháp.
- **Chưa có dữ liệu**: nếu chưa làm đề nào và chưa làm bài ngữ pháp, phần phân tích hiện
  "Chưa có dữ liệu — làm một đề để xem phân tích" kèm nút mở lớp ôn thi (không hiện số 0
  gây hiểu lầm).

Mọi số liệu đều tính trực tiếp trong trình duyệt từ localStorage (lịch sử làm bài
`esp-history`, từ đã thuộc `esp-learned`, tiến độ ngữ pháp `esp-grammar`) — không có
backend, không thư viện biểu đồ (cột vẽ bằng CSS thuần).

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
  Mặt trước (từ vựng): ảnh minh họa ở trên, từ tiếng Anh ở dưới — bố cục gọn,
  ảnh rồi mới tới từ. Mặt sau (nghĩa): nghĩa tiếng Việt + giải nghĩa tiếng Anh + ví dụ,
  chỉ có chữ, không có ảnh.
  Có nút Trước / Sau, Xáo trộn, tiến độ "x / n" trong topic, nút "Đã thuộc" cho từng từ,
  kèm lọc "Tất cả / Chưa thuộc". Tiến độ "Đã thuộc" lưu trong trình duyệt.
  Thẻ có hiệu ứng lật 3D khi bấm và hiệu ứng trượt/mờ khi chuyển thẻ (Sau: vào từ phải,
  Trước: vào từ trái, Xáo trộn: mờ dần; tắt khi hệ thống bật giảm chuyển động).
- **Bài tập**: bài tập trong giáo trình của topic đó (trắc nghiệm bấm chọn, chấm đúng/sai ngay;
  câu hỏi mở có nút "Xem đáp án"). Cả 12 topic đều có bài tập.

### Lớp Ngữ pháp — 12 chuyên đề (theo giáo trình)

Mỗi topic có một chuyên đề ngữ pháp lấy từ mục 3.1 Grammar revision của giáo trình:

1. Past Simple & Present Perfect · 2. Describing function & Prepositions of place
3. Passive Voice · 4. allow / enable / let / make / have / get
5. Relative clauses with a participle · 6. Predictions: certainty expressions
7. If-sentences, types 1 and 2 · 8. Instructions / complex instructions
9. If X, then Y · Do until · Do while · 10. -ing form: as noun and after prepositions
11. Warnings · 12. Requirements: need to, have to, must

Mỗi chuyên đề gồm: giải thích ngắn gọn bằng tiếng Việt + ví dụ lấy từ giáo trình,
rồi làm bài tập ngữ pháp của topic đó (trắc nghiệm chấm ngay khi bấm chọn;
câu mở viết đáp án rồi bấm **\"Chấm tất cả bằng AI\"** — chấm gộp trong 1 lần gọi Gemini,
hoặc tự chấm Đúng/Sai từng câu nếu chưa có key). Tiến độ từng chuyên đề lưu trong trình duyệt.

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

### Giới hạn 60 phút + toàn màn hình

- Mỗi đề thi (Final Test EIT và đề luyện tổng hợp) làm trong **60 phút**.
  Bấm **\"Bắt đầu làm bài\"** để bắt đầu tính giờ — đồng hồ đếm ngược (mm:ss) hiện trong bảng điểm,
  cảnh báo khi còn 10 phút và 5 phút, **hết giờ tự động nộp** và lưu vào lịch sử (ghi chú \"Hết giờ\").
  Mốc bắt đầu lưu trong trình duyệt nên tắt trang hay tải lại cũng không reset giờ.
  Nút **\"Làm lại\"** xóa bài làm cũ và bắt đầu tính giờ lại từ đầu.
- Nút **\"⛶ Toàn màn hình\"** ở đầu trang ôn thi: làm bài toàn màn hình (bấm lại hoặc phím Esc để thoát).

### Chấm điểm

- **Ngữ pháp điền từ (Q3.1)**: chấm tự động theo quy tắc (so khớp đáp án, không phân biệt hoa/thường).
- **Câu mở (Q1, Q2, Q3.2, Q4)**: chấm bằng AI Gemini theo nghĩa
  (Đúng / Đúng một phần / Sai + nhận xét ngắn bằng tiếng Việt) — xem mục Chấm AI dưới.
  Nếu không dùng AI thì tự chấm Đúng/Sai ở từng câu. Tự chấm (nếu có) được ưu tiên hơn điểm AI.
- **\"Đã làm\"** đếm số câu đã viết đáp án (kể cả câu chưa chấm), nên nộp bài được ngay khi
  đã làm ít nhất một câu mà chưa tự chấm câu nào.
- **Bảng điểm** ở đầu mỗi đề hiện: điểm đã đạt / tổng điểm, số câu đúng / tổng số câu, số câu đã làm.

### Chấm bằng AI (Gemini) + chatbot "Hỏi về đáp án"

- Nút **"Chấm bằng AI"** ở mỗi đề: gửi các câu mở đã viết đáp án cho Gemini
  (model `gemini-3.5-flash` — model `gemini-2.0-flash` đã bị Google ngừng hỗ trợ)
  để chấm theo nghĩa, trả về từng câu: Đúng / Đúng một phần / Sai
  kèm nhận xét ngắn. **Tất cả câu mở của một đề được chấm gộp trong 1 lần gọi API duy nhất.**
  Kết quả AI lưu lại cùng bài làm. Lớp Ngữ pháp dùng chung cách chấm này
  (nút "Chấm tất cả bằng AI" cho cả chuyên đề).
- Ô chat **"Hỏi về đáp án"** ở cuối trang ôn thi: hỏi vì sao một đáp án đúng/sai,
  Gemini giải thích dựa trên đề thi và đáp án mẫu (không bịa ngoài tài liệu).

#### Cách cung cấp API key Gemini (key không bao giờ bị commit)

Key **không** lưu trong repo và **không** hard-code trong code. Người dùng
**không cần nhập key thủ công**: file `config.local.js` (đã có sẵn trên máy,
cạnh `index.html`) được nạp **đồng bộ trước `app.js`**, nên key đã có sẵn ngay
khi web mở lên — mục "Cài đặt chấm AI (Gemini)" chỉ hiện "Đã có key sẵn ✓"
với key đã che bớt (4 ký tự đầu + 4 ký tự cuối), không hiện ô nhập trống.
Chỉ khi máy chưa có file này mới hiện ô nhập key (lưu vào localStorage,
xóa được bằng nút "Xóa key").

Tạo file `config.local.js` với nội dung:
```js
window.GEMINI_API_KEY = 'KEY_CUA_BAN';
```
File này đã có trong `.gitignore` nên không bao giờ bị commit.

Lấy key miễn phí tại [Google AI Studio](https://aistudio.google.com/apikey).
Nếu chưa có key hoặc gọi API lỗi, web hiện thông báo rõ ràng và tự động dùng lại
tự chấm Đúng/Sai ở từng câu — mọi tính năng khác vẫn chạy bình thường.

#### Lấy key miễn phí của riêng bạn (dành cho người dùng khác)

Key chấm AI trên máy của chủ repo chỉ dùng được trên máy đó — người khác
mở web lên sẽ cần key Gemini của riêng mình (miễn phí, lấy trong 1 phút).
Không cần key vẫn học và làm đề bình thường, chỉ chấm bằng tự chấm Đúng/Sai.

1. Mở [Google AI Studio](https://aistudio.google.com/apikey) và đăng nhập
   bằng tài khoản Google của bạn.
2. Bấm **Get API key** (hoặc **Create API key**) để tạo một key mới,
   rồi bấm biểu tượng copy để sao chép key.
3. Mở web học, vào mục **Cài đặt chấm AI (Gemini)**, dán key vào ô
   và bấm lưu — từ đó nút "Chấm bằng AI" và chatbot "Hỏi về đáp án"
   chạy bằng key của bạn.
4. Key miễn phí của Google có giới hạn lượt dùng mỗi ngày, nhưng chấm bài
   ôn thi thì thoải mái. Key chỉ lưu trong trình duyệt của bạn
   (localStorage), không gửi đi đâu khác ngoài API của Google.
   **Không chia sẻ key của bạn lên mạng hay đưa vào repo công khai.**

### Giao diện sáng/tối

Nút 🌙/☀️ ở góc trên bên phải. Lựa chọn được lưu trong trình duyệt;
mặc định theo chế độ của hệ thống. Dark mode giữ nguyên bố cục, bo góc và card gradient,
chỉ đổi sang tông tối dịu hơn.

## Dữ liệu

- `data/vocab.json` — 356 từ vựng, 12 topic (từ + giải nghĩa tiếng Anh + ví dụ).
  Giải nghĩa tiếng Anh lấy theo đúng bảng từ vựng "IT's specific vocabularies"
  trong giáo trình, không bịa thêm.
- `data/vi-gloss.json` — nghĩa tiếng Việt cho 356 từ, theo đúng cột Vietnamese
  của bảng từ vựng trong giáo trình.
- `data/vocab-images.json` — ảnh minh họa cho flashcard: map `{"từ": "URL ảnh"}`,
  đủ 332/332 từ riêng (356 lượt xuất hiện). Ảnh lấy từ **Wikimedia Commons**
  (ảnh công khai, giấy phép tự do, đường dẫn ổn định dạng
  `thumb.wikimedia.org/...`, không tự vẽ, không lấy ảnh từ blog/shop);
  mỗi URL đều đã kiểm chứng trả về ảnh thật (HTTP 200 + content-type image).
  Ảnh chỉ hiện ở **mặt trước** của flashcard (ảnh ở trên, từ tiếng Anh ở dưới),
  tải lười (`loading="lazy"`); nếu một ảnh lỗi khi tải thì thẻ tự ẩn ảnh đi
  và chỉ hiện chữ — không bao giờ hiện icon ảnh vỡ. Từ nào không có ảnh
  thì mặt trước chỉ hiện từ như cũ.
- `data/topic-exercises.json` — 65 bài tập từng topic trích từ giáo trình.
- `data/exam.json` — đề Final Test EIT + đáp án mẫu.
- `data/mock-pool.json` — nguồn trộn đề luyện: 12 bài đọc chính trong giáo trình
  + 91 câu hỏi đọc hiểu có đáp án mẫu, 65 bài ngữ pháp (84 chỗ trống),
  109 câu mô tả chức năng, 5 context đặt câu hỏi (24 câu).
- `data/grammar.json` — giải thích ngữ pháp 12 topic: điểm ngữ pháp, tóm tắt tiếng Việt,
  quy tắc + ví dụ (trích từ mục 3.1 Grammar revision của giáo trình).
  Bài tập ngữ pháp lấy từ `data/topic-exercises.json` (38 bài, kể cả bài dịch).

Tiến độ học ("Đã thuộc"), bài làm thi thử, đề luyện đang làm và lịch sử nộp bài
lưu trong localStorage của trình duyệt (các key `esp-learned`, `esp-exam`, `esp-mock`,
`esp-grammar`, `esp-history`, `esp-theme`, `esp-gemini-key`), nên refresh trang không mất.
Nút "Làm lại" trong lớp ôn thi sẽ xóa bài làm của đề đó.


## Hiệu năng

- **Vẽ trang trước, tải dữ liệu sau**: mỗi trang chỉ chặn đợi đúng file dữ liệu mà lần vẽ
  đầu tiên cần — trang chủ không đợi file nào (vẽ ngay từ dữ liệu đã lưu trong trình duyệt,
  rồi tải nền và tự làm mới khi xong); lớp học: `vocab.json` (73KB); topic: vocab + gloss
  (~88KB); ôn thi: chỉ `exam.json` (12KB); ngữ pháp: grammar + exercises (~45KB). Trước đây
  trang chủ phải đợi ~156KB và trang ôn thi ~250KB mới vẽ. Các file còn lại (vd `mock-pool.json`
  108KB) chỉ tải nền hoặc khi thật sự cần (bấm "Tạo đề mới").
- **JSON đã rút gọn (minified)**: các file dữ liệu bỏ khoảng trắng thừa, tổng cộng nhẹ hơn
  ~46KB so với bản format đẹp (vd `vocab.json` 93KB → 73KB, `mock-pool.json` 127KB → 108KB).
  Nội dung không đổi; `python http.server` không nén gzip nên số byte này là thật.
- **Dữ liệu tải một lần, giữ trong bộ nhớ**: mỗi file JSON chỉ fetch + parse đúng 1 lần
  trong cả phiên (đo bằng harness: 6 file, 293KB → 247KB sau khi minify, mỗi file 1 lần).
- **localStorage chỉ parse 1 lần mỗi key**: trạng thái bài làm/từ đã thuộc/ngữ pháp/lịch sử
  được cache trong bộ nhớ sau lần đọc đầu (ghi qua `saveJSON` mới cập nhật cache). Trước đây
  một lần vẽ trang chủ parse lại state ~76 lần (vd state ngữ pháp ~50 lần); giờ còn ~4 lần
  parse cho cả phiên.
- **Chấm AI gộp**: tất cả câu mở của một đề (hoặc một chuyên đề ngữ pháp) chấm trong
  **1 lần gọi Gemini** thay vì 1 lần gọi mỗi câu.
- **Ít re-render**: tự chấm, chấm ngữ pháp, chấm AI và chatbot chỉ cập nhật đúng câu/bảng điểm
  bị thay đổi — không vẽ lại toàn bộ trang, không mất vị trí cuộn hay vị trí con trỏ khi đang gõ.
- **Autosave có debounce**: bài làm tự lưu sau 400ms ngừng gõ — cả ô điền từ ngữ pháp cũng
  vậy (trước đây mỗi phím gõ là một lần ghi toàn bộ state ra localStorage); nộp bài/chấm AI
  luôn đồng bộ nội dung đang gõ trước khi tính điểm, nên không mất chữ.
- **Đo được (harness QA, toàn bộ luồng người dùng)**: 40/40 kiểm tra đạt, chạy hết ~0,3s;
  số lần fetch dữ liệu không tăng sau tối ưu (vẫn 6 file, mỗi file 1 lần).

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
