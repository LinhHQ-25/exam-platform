import { FileText, ImageIcon, Upload, X } from "lucide-react";
import { useId, useRef, useState, type DragEvent } from "react";

const TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
const MAX_FILES = 3;
const MAX_BYTES = 5 * 1024 * 1024;

const size = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`);

/** Chọn ảnh hoặc PDF làm minh chứng. Máy chủ kiểm lại loại tệp theo nội dung thật. */
export default function ProofPicker({ files, onChange, error }: { files: File[]; onChange: (files: File[]) => void; error?: string }) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState("");
  const [over, setOver] = useState(false);
  const shown = problem || error;

  function add(list: FileList | null) {
    const next = [...files];
    setProblem("");
    for (const file of Array.from(list ?? [])) {
      if (!TYPES.includes(file.type)) setProblem(`${file.name} không phải ảnh JPG, PNG, WebP hoặc PDF.`);
      else if (file.size > MAX_BYTES) setProblem(`${file.name} lớn hơn 5 MB.`);
      else if (next.length >= MAX_FILES) setProblem(`Chọn nhiều nhất ${MAX_FILES} tệp.`);
      else next.push(file);
    }
    onChange(next);
    if (inputRef.current) inputRef.current.value = "";
  }

  function drop(event: DragEvent) {
    event.preventDefault();
    setOver(false);
    add(event.dataTransfer.files);
  }

  return (
    <div className={shown ? "field field-invalid" : "field"}>
      <span className="field-label" id={`${id}-label`}>
        Minh chứng
      </span>
      {files.length > 0 && (
        <ul className="proof-files">
          {files.map((file, index) => (
            <li key={`${file.name}-${index}`}>
              {file.type === "application/pdf" ? <FileText className="ic" aria-hidden="true" /> : <ImageIcon className="ic" aria-hidden="true" />}
              <span>{file.name}</span>
              <small>{size(file.size)}</small>
              <button type="button" className="icon-button" aria-label={`Bỏ ${file.name}`} onClick={() => onChange(files.filter((_, at) => at !== index))}>
                <X className="ic ic-small" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {files.length < MAX_FILES && (
        <label
          className={over ? "proof-drop is-over" : "proof-drop"}
          onDragOver={(event) => {
            event.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={drop}
        >
          <input
            ref={inputRef}
            type="file"
            accept={TYPES.join(",")}
            multiple
            aria-labelledby={`${id}-label`}
            aria-describedby={`${id}-hint`}
            onChange={(event) => add(event.target.files)}
          />
          <Upload className="ic" aria-hidden="true" />
          <span>
            {files.length ? "Thêm tệp" : "Chọn ảnh hoặc PDF"}
            <small id={`${id}-hint`}>Thẻ giảng viên, giấy xác nhận hoặc quyết định công tác. Tối đa 3 tệp, mỗi tệp 5 MB.</small>
          </span>
        </label>
      )}
      {shown && <p className="field-error">{shown}</p>}
    </div>
  );
}
