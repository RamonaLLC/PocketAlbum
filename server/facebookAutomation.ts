import {accountRestriction} from './adminActions.ts';
import {hiddenContent} from './communitySafety.ts';
import { dailyCutoff, dailyWinner, firstCoin, weekStart, weeklyRanking, type PageEvent } from './pageEvents.ts';
import { db, generateId } from './db.ts';
import { FacebookService } from './facebookService.ts';

export interface FacebookAutomationSettingsData {
  coin_posts_enabled: number;
  coin_post_frequency: 'immediate' | 'daily_digest' | 'weekly_showcase';
  leaderboard_weekly_enabled: number;
  leaderboard_monthly_enabled: number;
  leaderboard_overall_enabled: number;
  new_collectors_welcome_enabled: number;
  milestone_25_enabled: number;
  milestone_50_enabled: number;
  milestone_75_enabled: number;
  milestone_100_enabled: number;
  achievement_rank_enabled: number;
  achievement_vote_enabled: number;
  achievement_top10_enabled: number;
  achievement_num1_enabled: number;
  templates: Record<string, string>;
  updated_at: string;
}

export interface QueueItem {
  id: string;
  event_id: string;
  post_type: string;
  user_id: string | null;
  username: string | null;
  coin_id: string | null;
  album_id: string | null;
  content: string;
  image_url: string | null;
  link_url: string | null;
  status: 'PENDING' | 'PROCESSING' | 'PUBLISHED' | 'FAILED' | 'RETRYING' | 'CANCELLED';
  retry_count: number;
  max_retries: number;
  facebook_post_id: string | null;
  error_message: string | null;
  scheduled_at: string;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export class FacebookAutomationManager {
  /**
   * Get Automation Settings
   */
  public static getSettings(): FacebookAutomationSettingsData {
    try {
      const row = db.prepare(`SELECT value FROM facebook_settings WHERE key = 'automation'`).get() as { value: string } | undefined;
      if (row && row.value) {
        return JSON.parse(row.value);
      }
    } catch (err) {
      console.error('Error fetching Facebook automation settings:', err);
    }

    return {
      coin_posts_enabled: 1,
      coin_post_frequency: 'immediate',
      leaderboard_weekly_enabled: 1,
      leaderboard_monthly_enabled: 1,
      leaderboard_overall_enabled: 1,
      new_collectors_welcome_enabled: 1,
      milestone_25_enabled: 1,
      milestone_50_enabled: 1,
      milestone_75_enabled: 1,
      milestone_100_enabled: 1,
      achievement_rank_enabled: 1,
      achievement_vote_enabled: 1,
      achievement_top10_enabled: 1,
      achievement_num1_enabled: 1,
      templates: {
        coin_add: "🪙 NEW COIN ADDED TO POCKETALBUM! 🪙\n\nCollector: @{username}\n\nCoin:\n{coin}\n\nGrade:\n{grade}\n\nVariety:\n{variety}\n\nAlbum:\n{album}\n\nAnother coin has been added to the PocketAlbum community!\n\nView the collector's PocketAlbum collection:\n{link}",
        daily_digest: "🪙 POCKETALBUM DAILY COLLECTION UPDATE 🪙\n\nToday's collectors added:\n\n{coin_list}\n\nCongratulations to everyone growing their collections!\n\nExplore PocketAlbum:\n{link}",
        weekly_showcase: "🪙 POCKETALBUM WEEKLY COIN SHOWCASE 🪙\n\nThis week's newest additions include:\n\n{coin_list}\n\nCongratulations to our collectors!\n\nExplore PocketAlbum:\n{link}",
        leaderboard_weekly: "🏆 POCKETALBUM WEEKLY LEADERBOARD 🏆\n\n{top3}\n\nCongratulations to this week's top collectors!\n\nWho will take #1 next week?\n\nExplore PocketAlbum:\n{link}",
        leaderboard_monthly: "🏆 POCKETALBUM MONTHLY LEADERBOARD 🏆\n\n{top3}\n\nSaluting our premier monthly numismatists!\n\nExplore PocketAlbum:\n{link}",
        leaderboard_overall: "🏆 POCKETALBUM ALL-TIME LEADERBOARD 🏆\n\n{top3}\n\nThe highest-ranking numismatic masters of PocketAlbum!\n\nExplore PocketAlbum:\n{link}",
        new_collector: "🎉 WELCOME TO POCKETALBUM! 🎉\n\nPlease welcome @{username} to the PocketAlbum collecting community!\n\nThey're officially starting their collection journey.\n\nWelcome! 🪙\n\nExplore PocketAlbum:\n{link}",
        milestone: "🎉 COLLECTION MILESTONE! 🎉\n\nCongratulations to @{username}!\n\nTheir {album} album is now:\n\n💰 {milestone}% COMPLETE! 💰\n\nKeep collecting!\n\nExplore PocketAlbum:\n{link}",
        album_100: "🏆 ALBUM COMPLETE! 🏆\n\nCongratulations to @{username}!\n\nTheir {album} collection is officially:\n\n💯 100% COMPLETE! 💯\n\n🪙🏆🪙🏆🪙\n\nExplore PocketAlbum:\n{link}",
        achievement: "🌟 NUMISMATIC ACHIEVEMENT! 🌟\n\nKudos to @{username} for reaching a major milestone: {achievement_name}!\n\nExplore PocketAlbum:\n{link}"
      },
      updated_at: new Date().toISOString()
    };
  }

  /**
   * Save Automation Settings
   */
  public static saveSettings(settings: Partial<FacebookAutomationSettingsData>): FacebookAutomationSettingsData {
    const current = this.getSettings();
    const updated: FacebookAutomationSettingsData = {
      ...current,
      ...settings,
      templates: {
        ...current.templates,
        ...(settings.templates || {})
      },
      updated_at: new Date().toISOString()
    };

    db.prepare(`INSERT OR REPLACE INTO facebook_settings (key, value) VALUES ('automation', ?)`).run(JSON.stringify(updated));
    return updated;
  }

  /**
   * Resolve public link URL
   */
  public static getPocketAlbumLink(path: string = ''): string {
    const baseUrl = process.env.APP_URL || 'https://pocketalbum.com';
    const cleanBase = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
    const cleanPath = path ? (path.startsWith('/') ? path : `/${path}`) : '';
    return `${cleanBase}${cleanPath}`;
  }

  /**
   * Format template with variables
   */
  public static formatTemplate(template: string, vars: Record<string, string>): string {
    let result = template;
    for (const [k, v] of Object.entries(vars)) {
      result = result.replace(new RegExp(`\\{${k}\\}`, 'g'), v);
    }
    return result;
  }

  private static enqueuePost(params: PageEvent) {
    const conn = FacebookService.getConnection();
    if (conn.posting_mode !== 'auto') return { queued: false, message: 'Page publishing is paused.' };
    const eventId = 'page:' + conn.page_id + ':' + params.event_id;
    try {
      if (db.prepare('SELECT 1 FROM facebook_post_queue WHERE event_id=?').get(eventId)) {
        return { queued: false, message: 'This event has already been handled.' };
      }

      const id = generateId('fbpost');
      const now = new Date().toISOString();
      const scheduledAt = now;

      db.prepare(`
        INSERT INTO facebook_post_queue (
          id, event_id, post_type, user_id, username, coin_id, album_id,
          content, image_url, link_url, status, retry_count, max_retries,
          scheduled_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', 0, 5, ?, ?, ?)
      `).run(
        id,
        eventId,
        params.post_type,
        params.user_id || null,
        null,
        params.coin_id || null,
        null,
        params.content,
        null,
        null,
        scheduledAt,
        now,
        now
      );

      for (const subjectId of new Set([...(params.subject_user_ids ?? []), ...(params.user_id ? [params.user_id] : [])])) {
        db.prepare('INSERT OR IGNORE INTO facebook_post_subjects(queue_id,user_id) VALUES (?,?)').run(id, subjectId);
      }
      // Trigger immediate background processing asynchronously so it publishes quickly
      setImmediate(() => {
        FacebookAutomationManager.processFacebookQueue().catch(err => console.error('Immediate queue processing error:', err));
      });

      return { queued: true, message: 'Post successfully queued for publishing', queue_id: id };
    } catch (err: any) {
      console.error('Failed to enqueue Facebook post:', err);
      return { queued: false, message: `Failed to queue post: ${err.message}` };
    }
  }

  public static onCoinAdded(coinId: string, ownerId: string) {
    const since = FacebookService.enabledAt;
    if (!since) return { status: 'admin_disabled', message: 'Page publishing is paused.' };
    const event = firstCoin(ownerId, coinId, since, false);
    if (event) {
      const result = this.enqueuePost(event);
      return { status: result.queued ? 'queued' : 'opt_out', message: result.message };
    }
    if (firstCoin(ownerId, coinId, since, true)) {
      return { status: 'ask_needed', message: 'Share a first-coin welcome?' };
    }
    return { status: 'opt_out', message: 'No welcome to publish.' };
  }

  public static confirmCoinPost(coinId: string, ownerId: string) {
    const since = FacebookService.enabledAt;
    const event = since && firstCoin(ownerId, coinId, since, true);
    if (!event) return { success: false, message: 'This welcome is no longer eligible.' };
    const result = this.enqueuePost(event);
    return { success: result.queued, message: result.message };
  }

  public static adminPost(content: string, requestId: string) {
    return this.enqueuePost({ post_type: 'admin_post', event_id: 'admin-' + requestId, content });
  }

  private static lastDaily = '';
  private static lastWeekly = '';

  public static async runScheduledPosts(now = new Date()) {
    const since = FacebookService.enabledAt;
    if (!since) return;
    const daily = dailyCutoff(now);
    const weekly = weekStart(now);
    if (daily.toISOString() > since && daily.toISOString() !== this.lastDaily) {
      const event = dailyWinner(daily);
      if (event) this.enqueuePost(event);
      this.lastDaily = daily.toISOString();
    }
    if (weekly.toISOString() > since && weekly.toISOString() !== this.lastWeekly) {
      const event = weeklyRanking(weekly);
      if (event) this.enqueuePost(event);
      this.lastWeekly = weekly.toISOString();
    }
    return this.processFacebookQueue();
  }

  /**
   * Process pending items in Facebook publishing queue
   */
  public static async processFacebookQueue(): Promise<{ processed: number; published: number; failed: number }> {
    const now = new Date().toISOString();
    const since = FacebookService.enabledAt;
    const prefix = 'page:' + FacebookService.getConnection().page_id + ':';
    if (!since) return { processed: 0, published: 0, failed: 0 };
    const items = db.prepare(`
      SELECT * FROM facebook_post_queue
      WHERE status IN ('PENDING','RETRYING') AND scheduled_at <= ?
        AND created_at >= ? AND event_id LIKE ?
        AND post_type IN ('first_coin','weekly_ranking','top_coin','admin_post')
      ORDER BY scheduled_at LIMIT 10
    `).all(now, since, prefix + '%') as unknown as QueueItem[];

    let publishedCount = 0;
    let failedCount = 0;
    for (const item of items) {
      if (FacebookService.enabledAt !== since) break;
      const subjects=db.prepare('SELECT user_id FROM facebook_post_subjects WHERE queue_id=?').all(item.id);
      const moderated=subjects.some(row=>accountRestriction(db,String(row.user_id))||hiddenContent(db,'profile',row.user_id));
      if(moderated || (item.coin_id && hiddenContent(db,'coin',item.coin_id)) || (item.user_id && (accountRestriction(db,item.user_id)||hiddenContent(db,'profile',item.user_id)))){
        this.cancelPost(item.id);continue;
      }
      if (item.post_type==='weekly_ranking'&&subjects.some(row=>!db.prepare("SELECT 1 FROM users WHERE id=? AND is_collection_private=0 AND facebook_sharing_pref='auto'").get(row.user_id))){
        this.cancelPost(item.id);continue;
      }
      if (item.user_id) {
        const owner = db.prepare(`
          SELECT u.facebook_sharing_pref AS pref FROM users u JOIN collection_items c ON u.id=c.owner_id
          WHERE u.id=? AND c.id=? AND u.is_collection_private=0
        `).get(item.user_id, item.coin_id);
        if (!owner || owner.pref === 'never' || (item.post_type === 'top_coin' && owner.pref !== 'auto')) {
          this.cancelPost(item.id);
          continue;
        }
      }
      // An interval tick and a newly queued event may overlap.
      const claim = db.prepare(`UPDATE facebook_post_queue SET status='PROCESSING', updated_at=?
        WHERE id=? AND status IN ('PENDING','RETRYING')`).run(now, item.id);
      if (!claim.changes) continue;
      const result = await FacebookService.publishPost({ content: item.content });
      const updatedNow = new Date().toISOString();

      if (result.success) {
        db.prepare(`
          UPDATE facebook_post_queue
          SET status = 'PUBLISHED',
              facebook_post_id = ?,
              published_at = ?,
              error_message = NULL,
              updated_at = ?
          WHERE id = ?
        `).run(result.facebook_post_id || null, updatedNow, updatedNow, item.id);
        publishedCount++;
      } else {
        const nextRetryCount = (item.retry_count || 0) + 1;
        const isPermanent = result.is_permanent_error || nextRetryCount >= item.max_retries;

        if (isPermanent) {
          db.prepare(`
            UPDATE facebook_post_queue
            SET status = 'FAILED',
                error_message = ?,
                retry_count = ?,
                updated_at = ?
            WHERE id = ?
          `).run(result.error || 'Failed to publish to Facebook', nextRetryCount, updatedNow, item.id);
          failedCount++;
        } else {
          // Exponential backoff: 2^retry minutes
          const backoffMinutes = Math.pow(2, nextRetryCount);
          const nextScheduledAt = new Date(Date.now() + backoffMinutes * 60 * 1000).toISOString();

          db.prepare(`
            UPDATE facebook_post_queue
            SET status = 'RETRYING',
                error_message = ?,
                retry_count = ?,
                scheduled_at = ?,
                updated_at = ?
            WHERE id = ?
          `).run(result.error || 'Temporary API failure, retrying', nextRetryCount, nextScheduledAt, updatedNow, item.id);
          failedCount++;
        }
      }
    }

    return { processed: items.length, published: publishedCount, failed: failedCount };
  }

  /**
   * Manually retry a failed or cancelled post
   */
  public static manualRetryPost(queueId: string): { success: boolean; message: string } {
    try {
      const now = new Date().toISOString();
      const info = db.prepare(`
        UPDATE facebook_post_queue
        SET status = 'PENDING',
            error_message = NULL,
            scheduled_at = ?,
            updated_at = ?
        WHERE id = ? AND status IN ('FAILED','CANCELLED') AND created_at >= ?
      `).run(now, now, queueId, FacebookService.enabledAt ?? 'never');

      if (info.changes > 0) {
        // Trigger queue runner
        setImmediate(() => {
          FacebookAutomationManager.processFacebookQueue().catch(console.error);
        });
        return { success: true, message: 'Post reset to PENDING and scheduled for immediate retry' };
      }
      return { success: false, message: 'Post not found' };
    } catch (err: any) {
      return { success: false, message: err.message };
    }
  }

  /**
   * Cancel a pending or retrying post
   */
  public static cancelPost(queueId: string): { success: boolean; message: string } {
    try {
      const now = new Date().toISOString();
      const info = db.prepare(`
        UPDATE facebook_post_queue
        SET status = 'CANCELLED',
            updated_at = ?
        WHERE id = ? AND status IN ('PENDING', 'RETRYING')
      `).run(now, queueId);

      return { success: info.changes > 0, message: info.changes > 0 ? 'Post cancelled' : 'Post not found' };
    } catch (err: any) {
      return { success: false, message: err.message };
    }
  }

  /**
   * Delete a post from queue history
   */
  public static deletePost(queueId: string): { success: boolean; message: string } {
    try {
      const info = db.prepare(`DELETE FROM facebook_post_queue WHERE id = ?`).run(queueId);
      return { success: info.changes > 0, message: 'Post removed from history' };
    } catch (err: any) {
      return { success: false, message: err.message };
    }
  }
}
