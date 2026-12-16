interface Props extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  loading?: boolean;
  children: React.ReactNode;
}

export function LoadingButton({ loading, children, disabled, ...props }: Props) {
  return (
    <button {...props} disabled={disabled || loading} className={`primary-button ${props.className ?? ''}`}>
      {loading ? <span className="spinner" aria-label="Loading" /> : children}
    </button>
  );
}
