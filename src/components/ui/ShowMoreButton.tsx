import type { FC } from '../../lib/teact/teact';

import useOldLang from '../../hooks/useOldLang';

import Button from './Button';

import './ShowMoreButton.scss';

type OwnProps = {
  count: number;
  isLoading?: boolean;
  onClick: () => void;
};

const ShowMoreButton: FC<OwnProps> = ({
  count,
  isLoading,
  onClick,
}) => {
  const lang = useOldLang();

  return (
    <Button
      className="ShowMoreButton"
      color="translucent"
      isText
      isLoading={isLoading}
      isRtl={lang.isRtl}
      onClick={onClick}
      iconName="down"
    >
      {`${lang('ChatListSearchShowMore')} (${count})`}
    </Button>
  );
};

export default ShowMoreButton;
