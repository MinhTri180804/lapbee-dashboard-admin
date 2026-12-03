/**
 * Hand-typed because openapi.json does not list action names. Source: the domain events in
 * lapbee-backend/src/modules/{identity,site,media,content}/domain/events.ts.
 */
export const AUDIT_ACTIONS: readonly { action: string; label: string }[] = [
  { action: 'identity.login.succeeded', label: 'Đăng nhập' },
  { action: 'identity.login.failed', label: 'Đăng nhập thất bại' },
  { action: 'identity.login.locked', label: 'Khoá đăng nhập' },
  { action: 'identity.logout', label: 'Đăng xuất' },
  { action: 'identity.reauth.succeeded', label: 'Xác thực lại' },
  { action: 'identity.reauth.failed', label: 'Xác thực lại thất bại' },
  { action: 'identity.password.changed', label: 'Đổi mật khẩu' },
  { action: 'identity.password.change_failed', label: 'Đổi mật khẩu thất bại' },
  { action: 'identity.password.reset_link_created', label: 'Tạo link đặt lại mật khẩu' },
  { action: 'identity.password.set_via_link', label: 'Đặt mật khẩu qua link' },
  { action: 'identity.session.revoked', label: 'Thu hồi phiên' },
  { action: 'identity.user.created', label: 'Tạo người dùng' },
  { action: 'identity.user.updated', label: 'Sửa người dùng' },
  { action: 'identity.user.disabled', label: 'Vô hiệu hoá người dùng' },
  { action: 'identity.user.enabled', label: 'Kích hoạt lại người dùng' },
  { action: 'identity.user.unlocked', label: 'Mở khoá đăng nhập' },
  { action: 'identity.role.created', label: 'Tạo vai trò' },
  { action: 'identity.role.updated', label: 'Sửa vai trò' },
  { action: 'identity.role.deleted', label: 'Xoá vai trò' },
  { action: 'identity.api_token.created', label: 'Tạo token API' },
  { action: 'identity.api_token.revoked', label: 'Thu hồi token API' },
  { action: 'site.settings.updated', label: 'Sửa thông tin website' },
  { action: 'site.item.created', label: 'Thêm mục website' },
  { action: 'site.item.updated', label: 'Sửa mục website' },
  { action: 'site.item.deleted', label: 'Xoá mục website' },
  { action: 'site.published', label: 'Xuất bản website' },
  { action: 'site.reverted', label: 'Hoàn tác website' },
  { action: 'site.restored', label: 'Khôi phục bản xuất bản' },
  { action: 'media.uploaded', label: 'Tải ảnh lên' },
  { action: 'media.updated', label: 'Sửa ảnh' },
  { action: 'media.moved', label: 'Chuyển ảnh' },
  { action: 'media.deleted', label: 'Xoá ảnh' },
  { action: 'media.folder.created', label: 'Tạo thư mục' },
  { action: 'media.folder.updated', label: 'Sửa thư mục' },
  { action: 'media.folder.deleted', label: 'Xoá thư mục' },
  { action: 'category.created', label: 'Tạo chuyên mục' },
  { action: 'category.updated', label: 'Sửa chuyên mục' },
  { action: 'category.deleted', label: 'Xoá chuyên mục' },
  { action: 'post.created', label: 'Tạo bài viết' },
  { action: 'post.updated', label: 'Sửa bài viết' },
  { action: 'post.published', label: 'Xuất bản bài viết' },
  { action: 'post.unpublished', label: 'Gỡ bài viết' },
  { action: 'post.deleted', label: 'Xoá bài viết' },
];

const LABELS = new Map(AUDIT_ACTIONS.map((a) => [a.action, a.label]));

/** Vietnamese label of a known action; an unknown action is shown as its raw name. */
export function auditActionLabel(action: string): string {
  return LABELS.get(action) ?? action;
}
