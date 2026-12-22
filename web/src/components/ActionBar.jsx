// The one main action on a screen. It sticks to the bottom of the column while you scroll,
// but takes up its own space, so it never covers the last thing on the page.
export default function ActionBar({ children, why }) {
  return (
    <div className="actionbar">
      <div className="actionbar__inner">
        {children}
        {why && <p className="actionbar__why">{why}</p>}
      </div>
    </div>
  );
}

export function Primary({ children, className = '', ...rest }) {
  return <button type="button" className={`btn btn--primary btn--big ${className}`} {...rest}>{children}</button>;
}
