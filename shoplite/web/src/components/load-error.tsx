import { StatusMessage } from './status-message';

interface Props {
  title: string;
  message: string;
  onRetry: () => void;
}

/** The one way every page says that something did not load. */
export function LoadError({ title, message, onRetry }: Props) {
  return (
    <StatusMessage
      title={title}
      isError
      action={
        <button type="button" className="button" onClick={onRetry}>
          Try again
        </button>
      }
    >
      {message}
    </StatusMessage>
  );
}
