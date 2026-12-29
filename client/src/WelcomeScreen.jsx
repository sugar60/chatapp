import ThemeToggle from "./ThemeToggle";

function WelcomeScreen({ name, setName, onEnter }) {
  return (
    <main className="entry-page welcome-page">
      <ThemeToggle />
      <div className="entry-art" aria-hidden="true">
        <span className="art-spark art-spark-one">✦</span>
        <span className="art-spark art-spark-two">✦</span>
        <span className="art-bubble">···</span>
      </div>
      <p className="entry-kicker">REAL-TIME MESSAGING</p>
      <h1 className="entry-title">Chat Room</h1>
      <p className="entry-description">Welcome to the conversation.</p>
      <section className="welcome-card" aria-label="Join the chat">
        <form className="guest-form" onSubmit={onEnter}>
          <h2>Enter as guest</h2>
          <label htmlFor="display-name">Your name</label>
          <input
            id="display-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Enter your name..."
            maxLength={40}
            required
            autoFocus
          />
          <button
            className="welcome-action guest-action"
            type="submit"
            disabled={!name.trim()}
          >
            Enter the chat <span>→</span>
          </button>
        </form>
      </section>
    </main>
  );
}

export default WelcomeScreen;
