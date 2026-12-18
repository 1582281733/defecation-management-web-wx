import { api, AuthResponse, errorMessage, getToken, saveSession } from '../../utils/api';
import { resetReminderSeen } from '../../utils/reminders';

Page({
  data: {
    mode: 'login' as 'login' | 'register',
    username: '',
    password: '',
    confirm: '',
    error: '',
    submitting: false,
  },

  onLoad() {
    if (getToken()) {
      wx.switchTab({ url: '/pages/home/index' });
    }
  },

  onLoginMode() {
    this.setData({ mode: 'login', error: '' });
  },

  onRegisterMode() {
    this.setData({ mode: 'register', error: '' });
  },

  onUsernameInput(event: WechatMiniprogram.Input) {
    this.setData({ username: event.detail.value, error: '' });
  },

  onPasswordInput(event: WechatMiniprogram.Input) {
    this.setData({ password: event.detail.value, error: '' });
  },

  onConfirmInput(event: WechatMiniprogram.Input) {
    this.setData({ confirm: event.detail.value, error: '' });
  },

  async onSubmit() {
    if (this.data.submitting) {
      return;
    }
    const username = this.data.username.trim();
    const password = this.data.password;
    const register = this.data.mode === 'register';
    const invalid = this.authInvalid(username, password, register);
    if (invalid) {
      this.setData({ error: invalid });
      return;
    }
    this.setData({ submitting: true, error: '' });
    try {
      const path = register ? '/api/auth/register' : '/api/auth/login';
      const data = await api<AuthResponse>(path, {
        method: 'POST',
        body: { username: username, password: password },
      });
      saveSession(data.token, data.username);
      resetReminderSeen();
      wx.switchTab({ url: '/pages/home/index' });
    } catch (error) {
      this.setData({ error: errorMessage(error) });
    } finally {
      this.setData({ submitting: false });
    }
  },

  authInvalid(username: string, password: string, register: boolean): string {
    if (register && password !== this.data.confirm) {
      return '两次输入的密码不一致';
    }
    if (username.length < 2 || username.length > 20) {
      return '用户名需要 2 到 20 位';
    }
    if (password.length < 6 || password.length > 32) {
      return '密码需要 6 到 32 位';
    }
    return '';
  },
});
