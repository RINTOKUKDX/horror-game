package studio.launcher;
/** One foreground attempt. The caller must persist a pending marker BEFORE any POST. */
public final class LaunchSession {
    private final String name, repo;
    private final boolean budget;
    private final long startedAt;
    private boolean sent, terminal;
    public LaunchSession(String name, String repo, boolean budget, boolean pending, long now) {
        this.name=name; this.repo=repo; this.budget=budget; this.sent=pending; this.startedAt=now;
    }
    public boolean expired(long now) { return now < startedAt || now-startedAt >= 150000; }
    public LaunchPolicy.Action next(String actualName, String actualRepo, int status, String state, long now, boolean cancelled) {
        if (terminal || cancelled || expired(now)) { terminal=true; return LaunchPolicy.Action.STOP; }
        LaunchPolicy.Action a=LaunchPolicy.decide(name,actualName,repo,actualRepo,status,state,budget,sent);
        if (a==LaunchPolicy.Action.START_ONCE) sent=true;
        if (a==LaunchPolicy.Action.STOP || a==LaunchPolicy.Action.OPEN_BROWSER) terminal=true;
        return a;
    }
    public static boolean acceptedStart(int status) {return status==200 || status==304;}
}
