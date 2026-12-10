"use client";

import { usePathname } from "next/navigation";

/** Bọc nội dung trang: mỗi lần đổi route, nội dung mới hiện dần (mờ -> rõ)
 *  thay vì cắt cứng. Chỉ animate opacity nên không phá position:fixed của
 *  popup/widget con (transform mới phá, opacity thì không). */
export default function PageFade({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  return (
    <div key={path} className="page-fade">
      {children}
    </div>
  );
}
