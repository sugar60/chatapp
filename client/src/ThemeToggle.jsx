import { useEffect, useState } from "react";

function getTheme() {
  try {
    return localStorage.getItem("chat-theme") === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

function ThemeToggle() {
  const [theme, setTheme] = useState(getTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem("chat-theme", theme);
    } catch {
      // Theme still works when browser storage is unavailable.
    }
  }, [theme]);

  return (
    <button type="button" className="theme-toggle"
      aria-label={theme === "light" ? "Switch to dark theme" : "Switch to light theme"}
      onClick={() => setTheme(theme === "light" ? "dark" : "light")}>
      <span aria-hidden="true">{theme === "light" ? "☾" : "☀"}</span>
      {theme === "light" ? "Dark" : "Light"} mode
    </button>
  );
}

export default ThemeToggle;
