interface Props extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
}

export function Field({ label, ...props }: Props) {
  return (
    <label className="field">
      <span className="visually-hidden">{label}</span>
      <input placeholder={label} {...props} />
    </label>
  );
}
