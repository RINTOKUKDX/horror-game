package studio.launcher;
import static studio.launcher.LaunchPolicy.Action.*;
public final class LaunchSessionTest {
    static int count;
    static void check(boolean b){count++;if(!b)throw new AssertionError("case "+count);}
    static LaunchSession session(boolean budget,boolean pending){return new LaunchSession("demo-space","owner/repo",budget,pending,100);}
    static LaunchPolicy.Action step(LaunchSession s,String state,long now,boolean cancel){return s.next("demo-space","owner/repo",200,state,now,cancel);}
    public static void main(String[] args){
        LaunchSession s=session(true,false);
        check(step(s,"Shutdown",101,false)==START_ONCE);
        check(step(s,"Shutdown",102,false)==WAIT);
        check(step(s,"Starting",103,false)==WAIT);
        check(step(s,"Available",104,false)==OPEN_BROWSER);
        check(step(s,"Shutdown",105,false)==STOP);
        check(step(session(false,false),"Shutdown",101,false)==STOP);
        check(step(session(true,true),"Shutdown",101,false)==WAIT);
        check(step(session(true,false),"Shutdown",150100,false)==STOP);
        check(step(session(true,false),"Shutdown",101,true)==STOP);
        check(step(session(true,false),"Shutdown",99,false)==STOP);
        check(LaunchSession.acceptedStart(200));check(LaunchSession.acceptedStart(304));
        for(int status:new int[]{202,301,400,401,402,403,404,409,429,500})check(!LaunchSession.acceptedStart(status));
        System.out.println("PASS: "+count+" session checks; no API calls");
    }
}
