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
        check(LaunchPolicy.safeState(null).equals("Missing"));
        check(LaunchPolicy.safeState("Shutdown").equals("Shutdown"));
        check(LaunchPolicy.safeState("Unavailable").equals("Unavailable"));
        check(LaunchPolicy.safeState("Archived").equals("Archived"));
        check(LaunchPolicy.safeState("secret-value").equals("Unrecognized"));
        check(LaunchPolicy.diagnosis("demo-space","demo-space","owner/repo","OWNER/REPO",200,"Shutdown",true).equals("HTTP 200 / 対象名: 一致 / リポジトリ: 一致 / 状態: Shutdown / 予算確認: 済"));
        String mismatch=LaunchPolicy.diagnosis("demo-space","private-name","owner/repo","private/repo",200,"secret-value",false);
        check(mismatch.contains("対象名: 不一致"));
        check(mismatch.contains("リポジトリ: 不一致"));
        check(mismatch.contains("予算確認: 未"));
        check(!mismatch.contains("private")&&!mismatch.contains("secret-value"));
        check(LaunchPolicy.diagnosis(null,null,null,null,404,null,false).equals("HTTP 404"));
        check(LaunchPolicy.diagnosis(null,null,null,null,200,null,false).contains("Missing"));
        System.out.println("PASS: " + checks + " mock checks; no network calls");
    }
}
