import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "./AuthContext";
import { signUpWithEmail, signInWithEmail, signInWithGoogle } from "./supabaseClient";
import "./Login.css";

function Login() {
  const { user } = useAuth();
  const [authMode, setAuthMode] = useState("login"); // 'login' or 'signup'
  const [authData, setAuthData] = useState({
    email: "",
    password: "",
    username: ""
  });
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState("");
  const navigate = useNavigate();

  // Redirect if already logged in
  React.useEffect(() => {
    if (user) {
      navigate("/dashboard");
    }
  }, [user, navigate]);

  const handleAuthInputChange = (e) => {
    setAuthData({
      ...authData,
      [e.target.name]: e.target.value
    });
    setAuthError("");
  };

  const handleSignUp = async (e) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError("");

    try {
      if (!authData.email || !authData.password || !authData.username) {
        throw new Error("Please fill in all required fields");
      }

      if (authData.password.length < 6) {
        throw new Error("Password must be at least 6 characters");
      }

      await signUpWithEmail({
        email: authData.email,
        password: authData.password,
        username: authData.username
      });

      // Auto-login after signup
      await signInWithEmail({
        email: authData.email,
        password: authData.password
      });

      navigate("/pricing?welcome=true");
    } catch (err) {
      setAuthError(err.message || "Failed to create account");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError("");

    try {
      if (!authData.email || !authData.password) {
        throw new Error("Please enter email and password");
      }

      await signInWithEmail({
        email: authData.email,
        password: authData.password
      });

      navigate("/dashboard");
    } catch (err) {
      setAuthError(err.message || "Failed to log in");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthLoading(true);
    setAuthError("");

    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err.message || "Failed to sign in with Google");
      setAuthLoading(false);
    }
  };

  return (
    <div className="login-page-wrapper">
      <div className="login-container">
        <div className="login-header">
          <Link to="/" className="login-logo">
            <span className="logo-text">SurveyMaker</span>
          </Link>
          <p className="login-subtitle">
            {authMode === 'login' 
              ? 'Sign in to your account' 
              : 'Create your account'
            }
          </p>
        </div>

        <div className="login-form-container">
          <div className="auth-toggle">
            <button 
              className={`toggle-btn ${authMode === 'login' ? 'active' : ''}`}
              onClick={() => setAuthMode('login')}
            >
              Sign In
            </button>
            <button 
              className={`toggle-btn ${authMode === 'signup' ? 'active' : ''}`}
              onClick={() => setAuthMode('signup')}
            >
              Get Started
            </button>
          </div>

          {authError && <div className="auth-error">{authError}</div>}

          <form onSubmit={authMode === 'signup' ? handleSignUp : handleLogin}>
            {authMode === 'signup' && (
              <input
                type="text"
                name="username"
                placeholder="Full Name"
                value={authData.username}
                onChange={handleAuthInputChange}
                required
              />
            )}
            
            <input
              type="email"
              name="email"
              placeholder="Email address"
              value={authData.email}
              onChange={handleAuthInputChange}
              required
            />
            
            <input
              type="password"
              name="password"
              placeholder="Password"
              value={authData.password}
              onChange={handleAuthInputChange}
              required
            />
            
            <button type="submit" disabled={authLoading} className="auth-submit">
              {authLoading ? 'Please wait...' : (authMode === 'signup' ? 'Create Account' : 'Sign In')}
            </button>
          </form>

          <div className="divider">or</div>

          <button onClick={handleGoogleSignIn} disabled={authLoading} className="google-btn">
            <svg width="20" height="20" viewBox="0 0 24 24">
              <path fill="#4285f4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
              <path fill="#34a853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
              <path fill="#fbbc05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
              <path fill="#ea4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
            </svg>
            Continue with Google
          </button>

          <div className="login-footer">
            <Link to="/" className="back-home">← Back to home</Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Login;