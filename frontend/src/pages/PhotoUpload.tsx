import { useMemo, type ReactNode } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";

import PageLoading from "../components/PageLoading";
import { PhotoButtons, PhotoList } from "../components/PhotoAnswer";
import Wordmark from "../components/Wordmark";
import { photoLinkApi, type PhotoPage } from "../lms";
import { clockText, useTimeLeft } from "../useClock";
import { useDocumentTitle } from "../useDocumentTitle";
import { useLoad } from "../useLoad";
import { usePhotoPages, type PhotoTarget } from "../usePhotoPages";

function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="shoot">
      <header className="shoot-top">
        <Wordmark />
      </header>
      <main className="shoot-main" id="noi-dung">
        {children}
      </main>
    </div>
  );
}

function Ended({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Frame>
      <h1>{title}</h1>
      <p>{children}</p>
    </Frame>
  );
}

function Shoot({ page }: { page: PhotoPage }) {
  const place = `${page.attempt_id}/${page.question_id}`;
  const target = useMemo<PhotoTarget>(
    () => ({
      limit: page.limit,
      url: (photoId) => photoLinkApi.url(place, photoId),
      list: async () => (await photoLinkApi.get(place)).photos,
      add: (_, photoId, photo) => photoLinkApi.add(place, photoId, photo),
      remove: (photoId) => photoLinkApi.remove(place, photoId),
    }),
    [page.limit, place],
  );
  const pages = usePhotoPages(target, page.photos)!;
  const left = useTimeLeft(page.expires_at, page.server_time) ?? 0;
  const count = pages.kept.length + pages.outgoing.length;
  const sending = pages.outgoing.filter((photo) => !photo.problem).length;

  if (left <= 0 && sending === 0)
    return (
      <Ended title="Đường dẫn đã hết hạn">
        {pages.kept.length > 0 ? `${pages.kept.length} ảnh đã gửi vẫn được giữ. ` : ""}Cần chụp thêm thì mở mã QR mới trên máy đang làm bài rồi quét lại.
      </Ended>
    );

  return (
    <Frame>
      <p className="shoot-exam">{page.title}</p>
      <h1>
        Bài của {page.given_name}, câu {page.number}
      </h1>
      <PhotoList pages={pages} questionId={page.question_id} />
      <PhotoButtons room={page.limit - count} camera onFiles={(files) => pages.add(page.question_id, files)} />
      {pages.problem && (
        <p className="field-error" role="alert">
          {pages.problem}
        </p>
      )}
      {count === 0 ? (
        <ul className="shoot-tips">
          <li>Đặt giấy trên mặt phẳng, chỗ đủ sáng.</li>
          <li>Chụp thẳng từ trên xuống, thấy đủ bốn góc giấy.</li>
          <li>Mỗi trang một ảnh, theo đúng thứ tự.</li>
        </ul>
      ) : (
        <p className="shoot-state" role="status">
          {sending > 0 ? `Đang gửi ${sending} ảnh, chờ một chút.` : `Đã gửi ${pages.kept.length} ảnh. Chụp tiếp trang sau, hoặc quay lại máy tính để làm tiếp.`}
        </p>
      )}
      <p className="shoot-left">Đường dẫn dùng được thêm {clockText(left)}.</p>
    </Frame>
  );
}

/**
 * Mở từ mã QR lúc làm bài. Không đăng nhập; trang chỉ biết tên bài, tên gọi và số câu, không có nội dung đề.
 * Mã trong đường dẫn được đổi lấy vé rồi bỏ khỏi thanh địa chỉ, nên tải lại trang vẫn dùng tiếp được tới khi vé hết hạn.
 */
export default function PhotoUploadPage() {
  const { attempt, question } = useParams();
  const { hash } = useLocation();
  const navigate = useNavigate();
  const token = hash.slice(1);
  const place = attempt && question ? `${attempt}/${question}` : "";
  const { data, error, loading, reload } = useLoad<PhotoPage>(async () => {
    if (!token) return photoLinkApi.get(place || "0/0");
    const page = await photoLinkApi.open(token);
    navigate(`/chup-bai/${page.attempt_id}/${page.question_id}`, { replace: true });
    return page;
  }, [token, place]);
  useDocumentTitle(data ? `Chụp bài câu ${data.number}` : "Chụp bài viết tay");
  if (data) return <Shoot key={`${data.attempt_id}/${data.question_id}`} page={data} />;
  if (loading) return <PageLoading />;
  return error?.status === 409 ? (
    <Ended title="Bài này đã nộp">Không gửi thêm ảnh được nữa. Bạn có thể đóng trang này.</Ended>
  ) : error?.status === 404 || error?.status === 422 ? (
    <Ended title="Đường dẫn đã hết hạn">Mở mã QR mới trên máy đang làm bài rồi quét lại.</Ended>
  ) : (
    <Ended title="Chưa kết nối được">
      {error?.message}{" "}
      <button type="button" className="text-button" onClick={() => void reload()}>
        Thử lại
      </button>
    </Ended>
  );
}
