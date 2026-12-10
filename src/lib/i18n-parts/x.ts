// Vùng A — chrome dùng chung (header/footer/auth/thông báo/nút dùng chung).
// Người gộp sẽ spread xVi/xEn vào dict vi/en trong src/lib/i18n.ts.
export const xVi = {
  // AuthGate
  x_forgot_title: "Quên mật khẩu",
  x_verify_title: "Xác nhận đăng ký",
  x_reset_title: "Đặt lại mật khẩu",
  x_close: "Đóng",
  x_agree_pre: "Tôi đồng ý với",
  x_terms_service: "Điều khoản dịch vụ",
  x_and: "và",
  x_privacy_policy: "Chính sách bảo mật",
  x_agree_of: "của",
  x_resend_q: "Chưa nhận được mã? ",
  x_resend: "Gửi lại mã",
  x_login_google: "Đăng nhập bằng Google",
  x_login_facebook: "Đăng nhập bằng Facebook",
  x_password: "Mật khẩu",
  x_forgot_link: "Quên mật khẩu?",
  x_full_name: "Họ tên",
  x_password_min: "Mật khẩu (tối thiểu 8 ký tự)",
  x_forgot_note: "Nhập email của tài khoản — hệ thống sẽ gửi mã xác nhận 6 số để đặt lại mật khẩu.",
  x_send_code: "Gửi mã xác nhận",
  x_back_to_login: "← Quay lại đăng nhập",
  x_code_note_pre: "Nhập mã 6 số đã gửi tới",
  x_verify_note_post: ". Mã có hiệu lực trong 10 phút.",
  x_code_label: "Mã xác nhận",
  x_back_to_register: "← Đăng ký lại",
  x_reset_note_post: " và đặt mật khẩu mới.",
  x_new_password_min: "Mật khẩu mới (tối thiểu 8 ký tự)",
  x_new_password_confirm: "Nhập lại mật khẩu mới",
  x_continue_pre: "Bằng việc tiếp tục, bạn đồng ý với",
  // NotificationBell
  x_notifications: "Thông báo",
  x_no_notifications: "Chưa có thông báo nào",
  // PrefsSwitch
  x_language: "Ngôn ngữ",
  x_currency: "Tiền tệ",
  x_vnd_name: "Việt Nam Đồng",
  // SearchBox
  x_search_placeholder: "Tìm game — ví dụ: Free Fire…",
  x_search_label: "Tìm game",
  x_search_results_label: "Kết quả tìm kiếm",
  // CopyBtn
  x_copy_code: "Chép mã",
  x_copied: "Đã chép",
  // WishlistBtn
  x_wish_login: "Đăng nhập để thêm yêu thích",
  x_wish: "Yêu thích",
  x_wish_remove: "Bỏ yêu thích game này",
  x_wish_add: "Thêm game vào yêu thích",
  x_wished: "Đã yêu thích",
  // GameNotifyBtn
  x_notify_login: "Đăng nhập để nhận thông báo game này",
  x_notify: "Nhận thông báo",
  x_notify_off: "Tắt nhận thông báo game này",
  x_notify_on_aria: "Nhận thông báo khi game này giảm giá",
  x_notify_title: "Nhận thông báo khi bất kỳ gói nào của game giảm giá",
  x_notify_on: "Đã bật thông báo",
  // BannerCarousel
  x_featured: "Giới thiệu",
  // SiteHeader
  x_nav_main: "Chính",
  // SiteFooter
  x_news_guides: "Tin tức & Hướng dẫn",
  x_system_status: "Trạng thái hệ thống",
  x_api_docs: "Tài liệu API",
  x_tabbar_label: "Điều hướng dưới",
  // error.tsx
  x_error_title: "Đã có lỗi xảy ra",
  x_error_body: "Trang tạm thời không tải được. Bạn thử tải lại — nếu vẫn lỗi, quay lại sau ít phút hoặc liên hệ hỗ trợ.",
  x_retry: "Thử lại",
  x_back_home: "Về trang chủ",
  // loading.tsx
  x_loading: "Đang tải",
};

export const xEn: { [K in keyof typeof xVi]: string } = {
  // AuthGate
  x_forgot_title: "Forgot password",
  x_verify_title: "Confirm sign-up",
  x_reset_title: "Reset password",
  x_close: "Close",
  x_agree_pre: "I agree to the",
  x_terms_service: "Terms of Service",
  x_and: "and",
  x_privacy_policy: "Privacy Policy",
  x_agree_of: "of",
  x_resend_q: "Didn't receive the code? ",
  x_resend: "Resend code",
  x_login_google: "Sign in with Google",
  x_login_facebook: "Sign in with Facebook",
  x_password: "Password",
  x_forgot_link: "Forgot password?",
  x_full_name: "Full name",
  x_password_min: "Password (at least 8 characters)",
  x_forgot_note: "Enter your account email — we'll send you a 6-digit verification code to reset your password.",
  x_send_code: "Send verification code",
  x_back_to_login: "← Back to log in",
  x_code_note_pre: "Enter the 6-digit code sent to",
  x_verify_note_post: ". The code is valid for 10 minutes.",
  x_code_label: "Verification code",
  x_back_to_register: "← Back to sign up",
  x_reset_note_post: " and set a new password.",
  x_new_password_min: "New password (at least 8 characters)",
  x_new_password_confirm: "Re-enter your new password",
  x_continue_pre: "By continuing, you agree to our",
  // NotificationBell
  x_notifications: "Notifications",
  x_no_notifications: "No notifications yet",
  // PrefsSwitch
  x_language: "Language",
  x_currency: "Currency",
  x_vnd_name: "Vietnamese Dong",
  // SearchBox
  x_search_placeholder: "Search games — e.g. Free Fire…",
  x_search_label: "Search games",
  x_search_results_label: "Search results",
  // CopyBtn
  x_copy_code: "Copy code",
  x_copied: "Copied",
  // WishlistBtn
  x_wish_login: "Log in to add to favorites",
  x_wish: "Favorite",
  x_wish_remove: "Remove this game from favorites",
  x_wish_add: "Add game to favorites",
  x_wished: "Favorited",
  // GameNotifyBtn
  x_notify_login: "Log in to get notifications for this game",
  x_notify: "Get notified",
  x_notify_off: "Turn off notifications for this game",
  x_notify_on_aria: "Get notified when this game goes on sale",
  x_notify_title: "Get notified when any pack for this game goes on sale",
  x_notify_on: "Notifications on",
  // BannerCarousel
  x_featured: "Featured",
  // SiteHeader
  x_nav_main: "Main",
  // SiteFooter
  x_news_guides: "News & Guides",
  x_system_status: "System status",
  x_api_docs: "API documentation",
  x_tabbar_label: "Bottom navigation",
  // error.tsx
  x_error_title: "Something went wrong",
  x_error_body: "This page couldn't load right now. Try reloading — if the problem persists, come back in a few minutes or contact support.",
  x_retry: "Try again",
  x_back_home: "Back to home",
  // loading.tsx
  x_loading: "Loading",
};
