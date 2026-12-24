import { FACEBOOK_PAGE_ID } from '../src/facebookPage.ts';

export interface FacebookConnectionData {
  status: 'connected' | 'disconnected';
  page_name: string;
  page_id: string;
  last_successful_post: string | null;
  last_failed_post: string | null;
  last_error_message: string | null;
  posting_mode: 'paused' | 'auto';
  owner_id?: string;
  server_configured: boolean;
  updated_at: string;
}

export interface PublishResult {
  success: boolean;
  facebook_post_id?: string;
  error?: string;
  is_permanent_error?: boolean;
}

// A Page token is a credential. Keep it in this server process only, never
// in the repository's SQLite file, API responses, browser storage or logs.
export class FacebookService {
  private static readonly base = 'https://graph.facebook.com/v25.0';
  private static session?: {
    token: string;
    info: FacebookConnectionData;
    enabledAt?: string;
  };

  public static getConnection(): FacebookConnectionData {
    return this.session?.info ?? {
      status: 'disconnected', page_name: '', page_id: '', posting_mode: 'paused',
      server_configured: Boolean(process.env.FACEBOOK_PAGE_ID === FACEBOOK_PAGE_ID && process.env.FACEBOOK_PAGE_ACCESS_TOKEN),
      last_successful_post: null, last_failed_post: null, last_error_message: null,
      updated_at: new Date().toISOString(),
    };
  }

  private static async verify(pageId: string, token: string) {
    if (!/^\d+$/.test(pageId) || !token || /^(mock_|test_|preconfigured_)/.test(token)) {
      throw new Error('Enter a numeric Page ID and a real Page access token.');
    }
    // A public lookup of /{page-id} alone would not establish the token's identity.
    const response = await fetch(this.base + '/me?fields=id,name,category', {
      headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(12000), redirect: 'error',
    });
    const page = await response.json();
    if (!response.ok || page.error || page.id !== pageId || !page.name || !page.category) {
      throw new Error('Meta could not verify this Page and token. Check the Page ID and Page permissions.');
    }
    return String(page.name);
  }

  public static async connectPage(params: { page_id?: string; access_token?: string }) {
    if (this.session) return { success: false, message: 'Disconnect the current Page before switching.' };
    const fromServer = !params.page_id && !params.access_token;
    const pageId = String((fromServer ? process.env.FACEBOOK_PAGE_ID : params.page_id) || '').trim();
    const token = String((fromServer ? process.env.FACEBOOK_PAGE_ACCESS_TOKEN : params.access_token) || '').trim();
    if (fromServer && pageId !== FACEBOOK_PAGE_ID) {
      return { success: false, message: 'Server credentials must be configured for the current PocketAlbum Page.' };
    }
    try {
      const name = await this.verify(pageId, token);
      if (this.session) return { success: false, message: 'A Page is already connected.' };
      this.session = {
        token,
        info: { ...this.getConnection(), status: 'connected', page_id: pageId, page_name: name },
      };
      return { success: true, message: 'Verified ' + name + '. Posting is paused.' };
    } catch {
      return { success: false, message: 'Unable to verify this Page with Meta. Check the Page ID, access token and network.' };
    }
  }

  public static disconnectPage() {
    this.session = undefined;
    return { success: true, message: 'Facebook Page disconnected.' };
  }

  public static async testConnection() {
    const session = this.session;
    if (!session) return { connected: false, message: 'No verified Facebook Page.' };
    try {
      const name = await this.verify(session.info.page_id, session.token);
      if (this.session !== session) return { connected: false, message: 'Page connection changed.' };
      session.info.page_name = name;
      return { connected: true, message: 'Meta verified ' + name + '. No post was sent.' };
    } catch {
      if (this.session === session) this.disconnectPage();
      return { connected: false, message: 'Page verification failed. Reconnect to continue.' };
    }
  }

  public static setPosting(mode: FacebookConnectionData['posting_mode'], ownerId: string) {
    if (!this.session) throw new Error('Connect a Page first.');
    const now = new Date().toISOString();
    this.session.enabledAt = mode === 'paused' ? undefined : now;
    Object.assign(this.session.info, {
      posting_mode: mode, owner_id: mode === 'paused' ? undefined : ownerId, updated_at: now,
    });
    return this.getConnection();
  }

  public static get enabledAt() {
    return this.session?.enabledAt;
  }

  // A deletion initiated by an authenticated collector may include a post
  // previously published by PocketAlbum. Never delete an arbitrary Page post.
  public static async removeOwnedPost(postId: string): Promise<boolean> {
    const session = this.session;
    if (!session || session.info.page_id !== FACEBOOK_PAGE_ID ||
      !new RegExp('^' + session.info.page_id + '_[0-9]+$').test(postId)) return false;
    try {
      const response = await fetch(this.base + '/' + postId, {
        method: 'DELETE', headers: { Authorization: 'Bearer ' + session.token },
        signal: AbortSignal.timeout(15000), redirect: 'error',
      });
      const result = await response.json();
      return response.ok && result?.success === true;
    } catch { return false; }
  }

  public static async publishPost(post: { content: string }): Promise<PublishResult> {
    const session = this.session;
    if (!session?.enabledAt) {
      return { success: false, error: 'Facebook posting is paused.', is_permanent_error: true };
    }
    const { info, token } = session;
    try {
      const response = await fetch(this.base + '/' + info.page_id + '/feed', {
        method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: post.content }), signal: AbortSignal.timeout(15000), redirect: 'error',
      });
      const data = await response.json();
      if (!response.ok || data.error || !data.id) {
        info.last_failed_post = new Date().toISOString();
        info.last_error_message = 'Meta rejected the post. Check Page permissions (HTTP ' + response.status + ').';
        if (data.error?.code === 190 && this.session === session) this.disconnectPage();
        return { success: false, error: info.last_error_message, is_permanent_error: response.status !== 429 };
      }
      info.last_successful_post = new Date().toISOString();
      info.last_error_message = null;
      return { success: true, facebook_post_id: String(data.id) };
    } catch {
      info.last_failed_post = new Date().toISOString();
      info.last_error_message = 'Delivery unconfirmed. Check the Page before retrying.';
      return { success: false, error: info.last_error_message, is_permanent_error: true };
    }
  }
}
