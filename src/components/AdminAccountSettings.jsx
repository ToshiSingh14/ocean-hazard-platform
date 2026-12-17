import React, { useState } from 'react';
import { changePassword } from '../api/authApi';
import { useAuth } from '../context/AuthContext';
import {
  Lock,
  KeyRound,
  CheckCircle2,
  LogOut,
  Clock,
  ShieldCheck
} from 'lucide-react';

export const AdminAccountSettings = ({ onMessage, onError }) => {
  const { user, logout, openRecoveryModal } = useAuth();

  // Change Password
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      onError?.('New password and confirmation do not match.');
      return;
    }
    setChangingPassword(true);
    onError?.(null);
    onMessage?.(null);
    try {
      await changePassword({ currentPassword, newPassword, confirmPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onMessage?.('Administrator password updated successfully. Previous sessions have been revoked.');
    } catch (err) {
      onError?.(err.message || 'Failed to update password');
    } finally {
      setChangingPassword(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* 1. Account Information */}
      <div className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-4 h-fit">
        <div className="flex items-center gap-2 text-slate-100 font-bold text-sm border-b border-slate-800 pb-3">
          <ShieldCheck className="w-4 h-4 text-amber-400" />
          <span>Account Information</span>
        </div>

        <div className="space-y-3 text-xs">
          <div>
            <span className="block text-[11px] text-slate-400">Administrator Name</span>
            <span className="font-semibold text-slate-100">{user?.name || 'Administrator'}</span>
          </div>

          <div>
            <span className="block text-[11px] text-slate-400">Registered Login Email</span>
            <span className="font-mono text-amber-300">{user?.email || '-'}</span>
          </div>

          <div className="flex items-center justify-between pt-1">
            <span className="text-[11px] text-slate-400">Account Status</span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-950 text-emerald-300 border border-emerald-800">
              <CheckCircle2 className="w-3 h-3" />
              {user?.isActive !== false ? 'Active (Single Admin)' : 'Inactive'}
            </span>
          </div>

          <div>
            <span className="block text-[11px] text-slate-400">Account Created</span>
            <span className="font-mono text-slate-300">
              {user?.createdAt ? new Date(user.createdAt).toLocaleString() : '-'}
            </span>
          </div>

          <div>
            <span className="block text-[11px] text-slate-400 flex items-center gap-1">
              <Clock className="w-3 h-3 text-slate-500" />
              <span>Last Login</span>
            </span>
            <span className="font-mono text-slate-300">
              {user?.lastLoginAt ? new Date(user.lastLoginAt).toLocaleString() : 'Current session'}
            </span>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-800">
          <button
            type="button"
            onClick={logout}
            className="w-full py-2 rounded-xl bg-red-950/70 hover:bg-red-900/80 text-red-300 border border-red-800/80 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Secure Logout</span>
          </button>
        </div>
      </div>

      {/* 2. Security */}
      <div className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-5 h-fit">
        <div className="flex items-center gap-2 text-slate-100 font-bold text-sm border-b border-slate-800 pb-3">
          <Lock className="w-4 h-4 text-amber-400" />
          <span>Security</span>
        </div>

        <form onSubmit={handleChangePassword} className="space-y-2.5">
          <label className="block text-xs font-semibold text-slate-300">Change Password</label>
          <input
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            required
            placeholder="Current password"
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 text-xs focus:outline-none focus:border-amber-500"
          />
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
            placeholder="New password (12+ chars, upper/lower/digit/special)"
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 text-xs focus:outline-none focus:border-amber-500"
          />
          <input
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
            placeholder="Confirm new password"
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 text-xs focus:outline-none focus:border-amber-500"
          />
          <button
            type="submit"
            disabled={changingPassword}
            className="w-full py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition-colors"
          >
            {changingPassword ? 'Updating...' : 'Update Password'}
          </button>
        </form>

        <div className="pt-4 border-t border-slate-800 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
            <KeyRound className="w-3.5 h-3.5 text-amber-400" />
            <span>Forgot Password Recovery</span>
          </div>
          <p className="text-[11px] text-slate-400">
            Reset password using a single-use recovery token generated by your deployment operator via the backend CLI.
          </p>
          <button
            type="button"
            onClick={openRecoveryModal}
            className="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 text-xs font-semibold transition-colors"
          >
            Enter Recovery Token
          </button>
        </div>
      </div>
    </div>
  );
};

export default AdminAccountSettings;
