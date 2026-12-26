import { beforeEach, describe, expect, it, vi } from 'vitest';

const { callApi, cache, save } = vi.hoisted(() => {
  window.matchMedia ||= () => (
    { matches: false, addEventListener() {}, addListener() {} } as unknown as MediaQueryList
  );
  window.CSS ||= { supports: () => false } as unknown as typeof CSS;
  return {
    callApi: vi.fn(),
    cache: new Map<string, object>(),
    save: vi.fn(),
  };
});

vi.mock('../../../api/gramjs', () => ({ callApi }));
vi.mock('../../../global/selectors/sharedState', () => ({ selectSharedSettings: () => ({}) }));
vi.mock('../../../util/cacheApi', () => ({
  fetch: (_: string, key: string) => Promise.resolve(cache.get(key)), save, remove: vi.fn(), Type: {},
}));
vi.mock('../../../util/localization', () => ({ loadAndChangeLanguage: vi.fn() }));

const LANGUAGES = ['bn', 'hi', 'km', 'ky', 'lo', 'mn', 'my', 'ne', 'pt', 'si', 'tet', 'th', 'tl', 'ur'];

// Official English strings used as the substitute pack when a language has no server pack
const ENGLISH_SUBSTITUTE: Record<string, string> = {
  "Privacy.ProfilePhoto": 'Profile Photos',
  "AccountSettings.Logout": 'Log Out',
  "ChannelIntro.CreateChannel": 'Create Channel',
  "Conversation.SearchPlaceholder": 'Search this chat',
  NoMessages: 'No messages here yet...',
  lng_media_download: 'Download',
  "InputAttach.Popover.Photo": 'Photo',
  "Common.Select": 'Select',
  AudioPlayerClose: 'Close',
  lng_report_reason_other: 'Other',
  VoipStopVideo: 'Stop Video',
  lng_group_call_leave: 'Leave',
  lng_call_status_incoming: 'is calling you...',
  lng_call_mute_audio: 'Mute',
  lng_call_unmute_audio: 'Unmute',
  lng_call_stop_video: 'Stop Video',
  lng_call_accept: 'Accept',
  lng_call_decline: 'Decline',
  lng_call_end_call: 'End Call',
  "AuthSessions.LogOut": 'Log Out',
  LastName: 'Last name (optional)',
  "Passcode.TurnOff": 'Turn Passcode Off',
  "Passcode.EnterPasscodePlaceholder": 'Enter your passcode',
  lng_contact_phone: 'Phone Number',
  "WebApp.ReloadPage": 'Reload Page',
  SelectAll: 'Select All',
  "Common.Back": 'Back',
  "Common.Close": 'Close',
  "Chat.Voice.Single.Close": 'Close',
  lng_edited: 'edited',
  "BoostGift.DateEnds": 'Ends',
  BoostingHowItWork: 'LEARN MORE',
  "Cache.ClearProgress": 'Please Wait...',
  "Channel.DiscussionGroup.LinkGroup": 'Link Group',
  "Channel.EditAdmin.Permission.BanUsers": 'Ban Users',
  "Channel.Management.AddModerator": 'Add Admin',
  "Channel.Persmission.Denied.SendMessages.DefaultRestrictedText": 'Sending messages is not allowed in this group.',
  "Channel.Persmission.Denied.SendMessages.Forever": 'The admins of this group have restricted your ability to send messages.',
  "ChannelStats.Recent.Header": 'TOP RECENT POSTS',
  "ChannelStats.SharesCount_ZeroValueHolder": 'No shares',
  "ChannelVisibility.Forwarding.ChannelInfo": 'Subscribers will be able to copy, save and forward content from this channel.',
  "ChannelVisibility.Forwarding.Disabled": 'Restrict Saving Content',
  "ChannelVisibility.Forwarding.Enabled": 'Allow Saving Content',
  "ChannelVisibility.Forwarding.GroupInfo": 'Members will be able to copy, save and forward content from this group.',
  "Chat.PanelUnpinAllMessages": 'Unpin All Messages',
  "Checkout.NewCard.CardholderNamePlaceholder": 'Cardholder Name',
  "Checkout.TotalAmount": 'Total',
  "Checkout.WebConfirmation.Title": 'Complete Payment',
  "Common.Yes": 'Yes',
  "Conversation.DefaultRestrictedMedia": 'Sending media isn\'t allowed in this group.',
  "Conversation.DeleteMessagesForEveryone": 'Delete for everyone',
  "Conversation.PinMessageAlert.PinAndNotifyMembers": 'Pin and notify all members',
  DeleteAndStop: 'Delete and block',
  DeleteContact: 'Delete Contact',
  EditAdminRights: 'Edit admin rights',
  ErrorSendRestrictedStickersAll: 'Sorry, sending stickers is not allowed in this group.',
  "FolderLinkScreen.LinkActionShare": 'Share',
  FolderLinkTitleAdd: 'Add Folder',
  GiftTelegramPremiumOrStarsTitle: 'Send a Gift',
  "Graph.ZoomOut": 'Zoom Out',
  "Group.Info.AdminLog": 'Recent Actions',
  "GroupInfo.InviteLinks": 'Invite Links',
  "InviteLink.Expired": 'expired',
  "InviteLink.InviteLink": 'Invite Link',
  "LastSeen.JustNow": 'last seen just now',
  "LastSeen.Offline": 'last seen a long time ago',
  "LiveLocationUpdated.JustNow": 'updated just now',
  "Message.RecommendedLabel": 'recommended',
  Permanent: 'Primary link',
  ProfileBotOpenApp: 'Open App',
  PublicShares: 'Public Shares',
  "ReportPeer.ReasonCopyright": 'Copyright',
  RevenueSharingAdsUnderstood: 'Understood',
  SavedMessagesTab: 'Saved Messages',
  "Schedule.SendWhenOnline": 'Send When Online',
  SetAsAdmin: 'Promote to admin',
  "SharedMedia.EmptyTitle": 'No media files yet',
  "Star.Transaction.From": 'From',
  StarMySubscriptionsExpand: 'Show More',
  "Stars.Transaction.Date": 'Date',
  "Stars.Transaction.To": 'To',
  "Stars.Transaction.Via": 'Via',
  StarsGiftSent: 'Sent Gift',
  StarsRefunded: 'Refund',
  StarsSentUndo: 'Undo',
  "Stats.Message.PublicShares": 'Public Shares',
  "Stats.MessageTitle": 'Message Statistics',
  StealthMode: 'Stealth Mode',
  "Stickers.AddToFavorites": 'Add to Favorites',
  StickersCopy: 'Copy link',
  Story: 'Story',
  "Story.CaptionShowMore": 'Show more',
  "Story.Context.RemoveFromProfile": 'Remove from Profile',
  "Story.HeaderEdited": 'edited',
  "StoryList.ItemAction.Pin": 'Pin',
  "StoryList.ItemAction.Unpin": 'Unpin',
  "Time.JustNow": 'just now',
  "UserInfo.FirstNamePlaceholder": 'First Name',
  "UserInfo.LastNamePlaceholder": 'Last Name',
  lng_channel_add_users: 'Add users',
  lng_context_remove_from_group: 'Remove from group',
  lng_create_permanent_link_title: 'Primary link',
  lng_forum_no_messages: 'No messages',
  lng_group_invite_expire_custom: 'Custom',
  lng_group_invite_title: 'Invite links',
  lng_group_invite_usage_custom: 'Custom',
  lng_media_audio_empty: 'No voice messages here yet',
  lng_media_file_empty: 'No files here yet',
  lng_media_link_empty: 'No shared links here yet',
  lng_media_song_empty: 'No music files here yet',
  lng_mini_apps_disclaimer_title: 'Warning',
  lng_payments_card_cvc: 'CVC',
  lng_report_button: 'Report',
  lng_report_reason_child_abuse: 'Child Abuse',
  lng_report_reason_description: 'Description',
  lng_report_reason_pornography: 'Pornography',
  lng_report_reason_spam: 'Spam',
  lng_report_reason_violence: 'Violence',
  UsernameHelp: 'You can choose a username on **Telegram**. If you do, people will be able to find you by this username and contact you without needing your phone number.\\n\\nYou can use **a–z**, **0–9** and underscores. Minimum length is **5** characters.',
};

const PARTIAL_CONNECTED: Array<{ key: string; english: string; langs: string[] }> = [
  { key: 'Channel.TitleInfo', english: 'Channel Info', langs: ["bn", "hi", "km", "ky", "lo", "mn", "my", "ne", "si", "th", "tl", "ur"] },
];

const CONNECTED_KEYS = Object.keys(ENGLISH_SUBSTITUTE);
// Keys whose standard localized form legitimately equals the English text
const ALLOWED_SAME_AS_ENGLISH: Record<string, Set<string>> = {
  // Card security code acronym stays "CVC" across languages
  lng_payments_card_cvc: new Set(LANGUAGES),
  // "Total" is the standard Portuguese spelling as well
  'Checkout.TotalAmount': new Set(['pt']),
  // "via" is the same spelling in Portuguese
  'Stars.Transaction.Via': new Set(['pt']),
  // "spam" is the same spelling in Portuguese and Tetum
  lng_report_reason_spam: new Set(['pt', 'tet']),
};
const ALL_SUBSTITUTE = {
  ...ENGLISH_SUBSTITUTE,
  ...Object.fromEntries(PARTIAL_CONNECTED.map(({ key, english }) => [key, english])),
};

beforeEach(() => {
  vi.resetModules();
  cache.clear();
  save.mockClear();
  callApi.mockImplementation((_: string, { langCode }: { langCode: string }) => (
    Promise.resolve(langCode === 'en' ? { langPack: ALL_SUBSTITUTE } : undefined)
  ));
});

describe('connected translations through the old provider', () => {
  it.each(LANGUAGES)('%s renders all 119 connected keys as neither English nor raw key names', async (langCode) => {
    const provider = await import('../../../util/oldLangProvider');
    await provider.oldSetLanguage(langCode as never);
    const oldLang = provider.getTranslationFn();

    expect(oldLang.isEnglishSubstitute).toBe(true);

    CONNECTED_KEYS.forEach((key) => {
      const rendered = oldLang(key);
      const viaHelper = provider.oldTranslate(key);
      const english = ENGLISH_SUBSTITUTE[key];

      expect(rendered, `${langCode}:${key} should be non-empty`).toBeTruthy();
      expect(rendered, `${langCode}:${key} should not fall back to key`).not.toBe(key);
      if (!ALLOWED_SAME_AS_ENGLISH[key]?.has(langCode)) {
        expect(
          rendered.trim().toLowerCase(),
          `${langCode}:${key} should not equal English`,
        ).not.toBe(english.toLowerCase());
      }
      expect(viaHelper, `${langCode}:${key} oldTranslate should match getTranslationFn`).toBe(rendered);
    });
  });

  it.each(PARTIAL_CONNECTED)('$key renders as neither English nor raw key for its covered languages', async ({ key, english, langs }) => {
    for (const langCode of langs) {
      vi.resetModules();
      const provider = await import('../../../util/oldLangProvider');
      await provider.oldSetLanguage(langCode as never);
      const oldLang = provider.getTranslationFn();

      const rendered = oldLang(key);
      const viaHelper = provider.oldTranslate(key);

      expect(rendered, `${langCode}:${key} should be non-empty`).toBeTruthy();
      expect(rendered, `${langCode}:${key} should not fall back to key`).not.toBe(key);
      expect(
        rendered.trim().toLowerCase(),
        `${langCode}:${key} should not equal English`,
      ).not.toBe(english.toLowerCase());
      expect(viaHelper, `${langCode}:${key} oldTranslate should match getTranslationFn`).toBe(rendered);
    }
  });

  it.each(LANGUAGES)('%s formats v3 placeholder, numbered date/time, link, and plural keys accurately', async (langCode) => {
    const provider = await import('../../../util/oldLangProvider');
    await provider.oldSetLanguage(langCode as never);
    const oldLang = provider.getTranslationFn();

    const dateAtTime = oldLang('formatDateAtTime', ['__DATE__', '__TIME__']);
    expect(dateAtTime).toContain('__DATE__');
    expect(dateAtTime).toContain('__TIME__');
    expect(dateAtTime).not.toMatch(/%\d?\$?[sdf@]/);
    expect(dateAtTime.indexOf('__DATE__')).toBeLessThan(dateAtTime.indexOf('__TIME__'));

    const sendOn = oldLang('Conversation.ScheduleMessage.SendOn', ['__DATE__', '__TIME__']);
    expect(sendOn).toContain('__DATE__');
    expect(sendOn).toContain('__TIME__');
    expect(sendOn).not.toMatch(/%\d?\$?[sdf@]/);
    expect(sendOn.indexOf('__DATE__')).toBeLessThan(sendOn.indexOf('__TIME__'));

    const tos = oldLang('lng_credits_box_out_about');
    expect(tos.split('{link}')).toHaveLength(2);

    const viewsMany = oldLang('ChannelStats.ViewsCount', 5, 'i', 5);
    expect(viewsMany).toContain('5');
    expect(viewsMany).not.toMatch(/%\d?\$?[sdf@]/);

    const lastSeenOne = oldLang('LastSeen.MinutesAgo', 1, 'i', 1);
    expect(lastSeenOne).toBeTruthy();
    expect(lastSeenOne).not.toMatch(/%\d?\$?[sdf@]/);
    const lastSeenFive = oldLang('LastSeen.MinutesAgo', 5, 'i', 5);
    expect(lastSeenFive).toContain('5');
    expect(lastSeenFive).not.toMatch(/%\d?\$?[sdf@]/);

    const starsFive = oldLang('Stars', 5, 'i', 5);
    expect(starsFive).toContain('5');
    expect(starsFive).not.toMatch(/%\d?\$?[sdf@]/);
  });
});
