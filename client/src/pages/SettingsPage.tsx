import { useState, type FormEvent } from 'react';
import { Bell, KeyRound, User } from 'lucide-react';
import { ApiError, api } from '../api/client';
import { useAuth } from '../context/AuthContext';

export function SettingsPage() {
  const { user, patchLocalUser } = useAuth();
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [emailAlertsEnabled, setEmailAlertsEnabled] = useState(user?.emailAlertsEnabled ?? true);
  const [profileMsg, setProfileMsg] = useState('');
  const [profileErr, setProfileErr] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwdMsg, setPwdMsg] = useState('');
  const [pwdErr, setPwdErr] = useState('');
  const [savingPwd, setSavingPwd] = useState(false);

  if (!user) return null;

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    setProfileMsg('');
    setProfileErr('');
    setSavingProfile(true);
    try {
      const res = await api.users.updateMe({ displayName: displayName.trim(), emailAlertsEnabled });
      patchLocalUser(res.user);
      setProfileMsg('Đã lưu thông tin tài khoản.');
    } catch (err) {
      setProfileErr(err instanceof ApiError ? err.message : 'Cập nhật thất bại.');
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setPwdMsg('');
    setPwdErr('');
    setSavingPwd(true);
    try {
      const res = await api.users.changePassword({ currentPassword, newPassword });
      setPwdMsg(res.message);
      setCurrentPassword('');
      setNewPassword('');
    } catch (err) {
      setPwdErr(err instanceof ApiError ? err.message : 'Đổi mật khẩu thất bại.');
    } finally {
      setSavingPwd(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Cài đặt tài khoản</h1>
        <p className="text-sm text-slate-600">Quản lý thông tin hiển thị, nhắc nhở email và bảo mật.</p>
      </div>

      <form
        onSubmit={handleSaveProfile}
        className="space-y-4 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm"
      >
        <div className="flex items-center gap-2 text-base font-semibold text-slate-800">
          <User className="h-5 w-5 text-teal-700" />
          <h2>Thông tin & Thông báo Email</h2>
        </div>

        {profileMsg && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
            {profileMsg}
          </div>
        )}
        {profileErr && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {profileErr}
          </div>
        )}

        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">Email</label>
          <input
            type="text"
            disabled
            value={user.email}
            className="w-full rounded-lg border border-stone-200 bg-stone-100 px-3.5 py-2 text-sm text-slate-500"
          />
        </div>

        <div>
          <label htmlFor="set-name" className="mb-1 block text-sm font-medium text-slate-700">
            Tên hiển thị
          </label>
          <input
            id="set-name"
            type="text"
            required
            maxLength={100}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="w-full rounded-lg border border-stone-300 px-3.5 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-100"
          />
        </div>

        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-stone-200 bg-stone-50 p-3.5">
          <input
            type="checkbox"
            checked={emailAlertsEnabled}
            onChange={(e) => setEmailAlertsEnabled(e.target.checked)}
            className="mt-1 h-4 w-4 rounded border-stone-300 text-teal-700 focus:ring-teal-600"
          />
          <div>
            <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
              <Bell className="h-4 w-4 text-amber-600" />
              <span>Nhận email nhắc công việc quan trọng lúc 21:00</span>
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              Hàng ngày nhắc việc quan trọng trong ngày; Thứ 5 gộp thêm nhắc việc quan trọng trong tuần
              trước kỳ nghỉ cuối tuần (giờ Việt Nam).
            </p>
          </div>
        </label>

        <button
          type="submit"
          disabled={savingProfile}
          className="rounded-lg bg-teal-700 px-5 py-2 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:opacity-60"
        >
          {savingProfile ? 'Đang lưu...' : 'Lưu thay đổi'}
        </button>
      </form>

      <form
        onSubmit={handleChangePassword}
        className="space-y-4 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm"
      >
        <div className="flex items-center gap-2 text-base font-semibold text-slate-800">
          <KeyRound className="h-5 w-5 text-amber-600" />
          <h2>Đổi mật khẩu</h2>
        </div>

        {pwdMsg && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
            {pwdMsg}
          </div>
        )}
        {pwdErr && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {pwdErr}
          </div>
        )}

        <div>
          <label htmlFor="cur-pwd" className="mb-1 block text-sm font-medium text-slate-700">
            Mật khẩu hiện tại
          </label>
          <input
            id="cur-pwd"
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="w-full rounded-lg border border-stone-300 px-3.5 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-100"
          />
        </div>

        <div>
          <label htmlFor="new-pwd" className="mb-1 block text-sm font-medium text-slate-700">
            Mật khẩu mới (8–72 ký tự)
          </label>
          <input
            id="new-pwd"
            type="password"
            required
            minLength={8}
            maxLength={72}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full rounded-lg border border-stone-300 px-3.5 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-100"
          />
        </div>

        <button
          type="submit"
          disabled={savingPwd}
          className="rounded-lg bg-slate-800 px-5 py-2 text-sm font-semibold text-white transition hover:bg-slate-900 disabled:opacity-60"
        >
          {savingPwd ? 'Đang đổi...' : 'Đổi mật khẩu'}
        </button>
      </form>
    </div>
  );
}
