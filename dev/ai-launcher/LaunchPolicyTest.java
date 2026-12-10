package studio.launcher;
import static studio.launcher.LaunchPolicy.Action.*;
public final class LaunchPolicyTest {
    static int checks;
    static void check(boolean ok) { checks++; if (!ok) throw new AssertionError("Case " + checks); }
    static LaunchPolicy.Action d(int status, String state, boolean budget, boolean sent) {
        return LaunchPolicy.decide("demo-space", "demo-space", "owner/repo", "owner/repo", status, state, budget, sent);
    }
    public static void main(String[] args) {
        check(d(200,"Available",false,false)==OPEN_BROWSER);
        check(d(200,"Shutdown",false,false)==STOP);
        check(d(200,"Shutdown",true,false)==START_ONCE);
        check(d(200,"Shutdown",true,true)==WAIT);
        check(d(200,"Starting",true,true)==WAIT);
        check(d(200,"ShuttingDown",true,false)==WAIT);
        for (int status : new int[]{401,402,403,404,409,429,500}) check(d(status,"Shutdown",true,false)==STOP);
        for (String state : new String[]{"Unknown","Failed","Rebuilding","Unavailable","Archived","Deleted",null}) check(d(200,state,true,false)==STOP);
        check(LaunchPolicy.decide("demo-space","other-space","owner/repo","owner/repo",200,"Shutdown",true,false)==STOP);
        check(LaunchPolicy.decide("demo-space","demo-space","owner/repo","other/repo",200,"Shutdown",true,false)==STOP);
        check(!LaunchPolicy.validName("demo-space/../x"));
        check(!LaunchPolicy.validName("demo-space.evil.com"));
        check(LaunchPolicy.apiPath("demo-space").equals("/user/codespaces/demo-space"));
        check(LaunchPolicy.browserUrl("demo-space",123).equals("https://demo-space-8765.app.github.dev/?t=123"));
        System.out.println("PASS: " + checks + " mock checks; no network calls");
    }
}
