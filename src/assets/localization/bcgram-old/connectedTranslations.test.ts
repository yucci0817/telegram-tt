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
  'Privacy.ProfilePhoto': 'Profile Photos',
  'AccountSettings.Logout': 'Log Out',
  'ChannelIntro.CreateChannel': 'Create Channel',
  'Conversation.SearchPlaceholder': 'Search this chat',
  NoMessages: 'No messages here yet...',
  lng_media_download: 'Download',
  'InputAttach.Popover.Photo': 'Photo',
  'Common.Select': 'Select',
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
  'AuthSessions.LogOut': 'Log Out',
  LastName: 'Last name (optional)',
  'Passcode.TurnOff': 'Turn Passcode Off',
  'Passcode.EnterPasscodePlaceholder': 'Enter your passcode',
  lng_contact_phone: 'Phone Number',
  'WebApp.ReloadPage': 'Reload Page',
  SelectAll: 'Select All',
  'Common.Back': 'Back',
  'Common.Close': 'Close',
  'Chat.Voice.Single.Close': 'Close',
  lng_edited: 'edited',
};

const CONNECTED_KEYS = Object.keys(ENGLISH_SUBSTITUTE);

beforeEach(() => {
  vi.resetModules();
  cache.clear();
  save.mockClear();
  callApi.mockImplementation((_: string, { langCode }: { langCode: string }) => (
    Promise.resolve(langCode === 'en' ? { langPack: ENGLISH_SUBSTITUTE } : undefined)
  ));
});

describe('connected translations through the old provider', () => {
  it.each(LANGUAGES)('%s renders all 30 connected keys as neither English nor raw key names', async (langCode) => {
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
      expect(
        rendered.trim().toLowerCase(),
        `${langCode}:${key} should not equal English`,
      ).not.toBe(english.toLowerCase());
      expect(viaHelper, `${langCode}:${key} oldTranslate should match getTranslationFn`).toBe(rendered);
    });
  });
});
