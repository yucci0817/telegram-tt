import type { ElementRef } from '../../../../lib/teact/teact';
import { useState } from '../../../../lib/teact/teact';
import { getActions } from '../../../../global';

import type { BotAppPermissions } from '../../../../types';
import type {
  WebApp,
  WebAppInboundEvent,
  WebAppMediaAccessState,
  WebAppMediaKind,
  WebAppOutboundEvent,
} from '../../../../types/webapp';

import { buildWebAppAllowAttribute, WEB_APP_MEDIA_KINDS } from '../../../../util/browser/iframe';
import { getWebAppOrigin } from './useWebAppFrame';

import useEffectWithPrevDeps from '../../../../hooks/useEffectWithPrevDeps';
import useLastCallback from '../../../../hooks/useLastCallback';

function useWebAppMediaAccess(
  frameRef: ElementRef<HTMLIFrameElement>,
  sendEvent: (event: WebAppOutboundEvent) => void,
  forceReloadFrame: (url: string) => void,
  webApp?: WebApp,
  botId?: string,
  permissions?: BotAppPermissions,
  isInForeground?: boolean,
) {
  const { toggleUserMediaPermission } = getActions();

  // What the Mini App has asked for and the user has not answered yet
  const [requestedKinds, setRequestedKinds] = useState<WebAppMediaKind[]>();

  const allowAttribute = buildWebAppAllowAttribute(
    permissions, webApp?.isSameOrigin ? getWebAppOrigin(webApp.url) : undefined,
  );

  function buildAccessState(answers?: BotAppPermissions, isReloadRequired = false): WebAppMediaAccessState {
    const merged = { ...permissions, ...answers };
    const getStatus = (kind: WebAppMediaKind) => {
      if (merged[kind] === undefined) return 'not_requested';
      return merged[kind] ? 'granted' : 'denied';
    };

    return { camera: getStatus('camera'), microphone: getStatus('microphone'), reload_required: isReloadRequired };
  }

  const handleMediaAccessEvent = useLastCallback((event: WebAppInboundEvent) => {
    if (event.eventType === 'web_app_check_media_access') {
      sendEvent({ eventType: 'media_access_checked', eventData: { supported: true, ...buildAccessState() } });
    }

    if (event.eventType === 'web_app_request_media_access') {
      const kinds = WEB_APP_MEDIA_KINDS.filter(
        (kind) => event.eventData?.[kind] && permissions?.[kind] === undefined,
      );
      if (requestedKinds || !kinds.length || !botId || !isInForeground) {
        sendEvent({ eventType: 'media_access_requested', eventData: buildAccessState() });
        return;
      }

      setRequestedKinds(kinds);
    }
  });

  const answer = useLastCallback((isAccessGranted: boolean) => {
    if (!requestedKinds || !botId) return;

    requestedKinds.forEach((kind) => {
      toggleUserMediaPermission({ botId, kind, isAccessGranted });
    });
    const answers = Object.fromEntries(requestedKinds.map((kind) => [kind, isAccessGranted]));
    sendEvent({ eventType: 'media_access_requested', eventData: buildAccessState(answers, isAccessGranted) });
    setRequestedKinds(undefined);
  });

  const handleAccept = useLastCallback(() => answer(true));
  const handleReject = useLastCallback(() => answer(false));

  // The browser applies `allow` only when the frame navigates, and cannot stop a capture it already allowed,
  // so both granting and revoking reload the frame
  useEffectWithPrevDeps((prevDeps) => {
    const [prevCamera, prevMicrophone] = prevDeps;
    if (!prevDeps.length || !webApp || !frameRef.current) return;
    if (Boolean(prevCamera) === Boolean(permissions?.camera)
      && Boolean(prevMicrophone) === Boolean(permissions?.microphone)) return;

    frameRef.current.setAttribute('allow', allowAttribute);
    forceReloadFrame(webApp.url);
  }, [permissions?.camera, permissions?.microphone, allowAttribute, forceReloadFrame, frameRef, webApp]);

  return {
    allowAttribute, requestedKinds, handleMediaAccessEvent, handleAccept, handleReject,
  };
}

export default useWebAppMediaAccess;
