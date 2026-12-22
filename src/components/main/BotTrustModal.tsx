import type { FC } from '../../lib/teact/teact';
import {
  memo, useCallback, useMemo, useState,
} from '../../lib/teact/teact';
import { getActions } from '../../global';

import type { ApiUser } from '../../api/types';

import { getUserFullName } from '../../global/helpers';
import renderText from '../common/helpers/renderText';

import useLang from '../../hooks/useLang';
import useOldLang from '../../hooks/useOldLang';

import Checkbox from '../ui/Checkbox';
import ConfirmDialog from '../ui/ConfirmDialog';

export type OwnProps = {
  bot?: ApiUser;
  type?: 'game' | 'webApp' | 'botApp';
  shouldRequestWriteAccess?: boolean;
};

const BotTrustModal: FC<OwnProps> = ({ bot, type, shouldRequestWriteAccess }) => {
  const { cancelBotTrustRequest, markBotTrusted } = getActions();

  const [isWriteAllowed, setIsWriteAllowed] = useState(shouldRequestWriteAccess || false);

  const lang = useLang();
  const oldLang = useOldLang();

  const handleBotTrustAccept = useCallback(() => {
    markBotTrusted({ botId: bot!.id, isWriteAllowed });
  }, [markBotTrusted, isWriteAllowed, bot]);

  const handleBotTrustDecline = useCallback(() => {
    cancelBotTrustRequest();
  }, []);

  const title = type === 'game' ? oldLang('AppName') : lang('BotOpenPageTitle');
  const text = useMemo(() => {
    switch (type) {
      case 'game':
        return oldLang('BotPermissionGameAlert', getUserFullName(bot));
      case 'webApp':
        return lang('BotOpenPageMessage', { bot: getUserFullName(bot) || '' });
      case 'botApp':
      default:
        return oldLang('BotWebViewStartPermission');
    }
  }, [bot, type, lang, oldLang]);

  return (
    <ConfirmDialog
      isOpen={Boolean(bot)}
      onClose={handleBotTrustDecline}
      title={title}
      confirmHandler={handleBotTrustAccept}
    >
      {renderText(text, type === 'webApp' ? ['br', 'simple_markdown'] : ['simple_markdown'])}
      {shouldRequestWriteAccess && (
        <Checkbox
          className="dialog-checkbox"
          checked={isWriteAllowed}
          label={renderText(
            oldLang('WebApp.AddToAttachmentAllowMessages', bot?.firstName),
            ['simple_markdown'],
          )}
          onCheck={setIsWriteAllowed}
        />
      )}
    </ConfirmDialog>
  );
};

export default memo(BotTrustModal);
