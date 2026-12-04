const AuthLayout = ({ children }) => {
  return (
    <div className="auth-shell min-h-screen flex items-center justify-center px-4 pb-12 pt-28">
      {children}
    </div>
  );
};

export default AuthLayout;
