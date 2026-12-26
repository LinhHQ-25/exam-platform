import About from "../components/home/About";
import Gate from "../components/home/Gate";
import Hero from "../components/home/Hero";
import Stage from "../components/home/Stage";
import { useDocumentTitle } from "../useDocumentTitle";

/** Trang giới thiệu: web là gì, dành cho ai, thông tin chung và lời mời đăng ký. */
export default function HomePage() {
  useDocumentTitle("Hệ thống kiểm tra trực tuyến cho lớp học phần");
  return (
    <main className="home">
      <Hero />
      <Stage />
      <About />
      <Gate />
    </main>
  );
}
