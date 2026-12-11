package studio.launcher;
import android.app.Activity;
import android.app.AlertDialog;
import android.os.Bundle;
import android.os.SystemClock;
import android.os.Build;
import android.content.Intent;
import android.net.Uri;
import android.text.InputType;
import android.view.View;
import android.view.WindowManager;
import android.view.WindowInsets;
import android.view.WindowInsets.Type;
import android.widget.*;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;

public final class MainActivity extends Activity {
    private final AtomicInteger epoch=new AtomicInteger();
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private Future<?> task;
    private TokenVault vault;
    private TextView status;
    private Button launch;
    private TokenVault.Config config;
    private boolean trial(){return getPackageName().endsWith(".trial");}
    @Override public void onCreate(Bundle b){
        super.onCreate(b);vault=new TokenVault(this);
        if(!trial())try{config=vault.load();}catch(Exception e){config=null;}
        home(trial()?"オフライン試験版：認証・実起動なし":config==null?"初回設定が必要です":"接続状態を確認します");
        if(config!=null&&b==null)begin();
    }
    private LinearLayout page(String heading){
        ScrollView scroll=new ScrollView(this);
        LinearLayout root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);
        int pad=(int)(getResources().getDisplayMetrics().density*20);
        root.setPadding(pad,pad,pad,pad);scroll.addView(root);setContentView(scroll);
        if(Build.VERSION.SDK_INT>=30)scroll.setOnApplyWindowInsetsListener((v,insets)->{
            android.graphics.Insets bars=insets.getInsets(Type.systemBars()|Type.displayCutout());
            root.setPadding(pad+bars.left,pad+bars.top,pad+bars.right,pad+bars.bottom);return insets;});
        label(root,heading,25);label(root,"起動器 v"+LaunchPolicy.VERSION+" / 2026-12-11",14);return root;
    }
    private TextView label(LinearLayout root,String text,int size){
        TextView t=new TextView(this);t.setText(text);t.setTextSize(size);t.setPadding(0,8,0,8);root.addView(t);return t;
    }
    private Button button(LinearLayout root,String text,Runnable click){
        Button b=new Button(this);b.setText(text);b.setAllCaps(false);root.addView(b);b.setOnClickListener(v->click.run());return b;
    }
    private void browser(String url){try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(url)));}catch(Exception e){if(status!=null)status.setText("ブラウザを開けません。");}}
    private void cancel(){epoch.incrementAndGet();if(task!=null)task.cancel(true);task=null;if(launch!=null)launch.setEnabled(true);}
    private void home(String message){
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
        LinearLayout root=page("制作AI");
        status=label(root,message,18);
        label(root,"必要なときだけ起動します。Codespaceが稼働中でも、制作サーバーの接続はブラウザで確認します。",15);
        if(trial()){button(root,"模擬テスト（通信なし）",()->demo());label(root,"試験署名版です。本物の認証情報は入力できません。正式版とは別のアプリです。",15);return;}
        launch=button(root,"制作画面を開く",()->{if(config==null)settings();else begin();});
        button(root,"取消",()->{cancel();status.setText("確認を中断しました。送信済みの起動要求は取り消されません。");});
        button(root,"初回設定・変更",()->{cancel();settings();});
        button(root,"模擬テスト（通信なし）",()->{cancel();demo();});
        if(config!=null)button(root,"接続診断（起動しない）",()->diagnose());
        button(root,"GitHub管理画面",()->{cancel();browser("https://github.com/codespaces");});
        if(config!=null)button(root,"前回の起動要求の保留解除",()->{
            cancel();new AlertDialog.Builder(this).setTitle("重複起動防止")
                .setMessage("公式管理画面で対象が停止済みであること、起動処理が残っていないことを確認した場合のみ解除してください。解除だけでは起動しません。")
                .setNegativeButton("戻る",null).setPositiveButton("確認済み・解除",(d,w)->{vault.clearPending(config.name);status.setText("保留を解除しました。");}).show();
        });
    }
    private void demo(){
        LaunchSession s=new LaunchSession("demo-space","owner/repo",true,false,0);
        status.setText("模擬試験（本番通信なし）\n停止中: "+s.next("demo-space","owner/repo",200,"Shutdown",1,false)
            +"\n起動中: "+s.next("demo-space","owner/repo",200,"Starting",2,false)
            +"\n稼働中: "+s.next("demo-space","owner/repo",200,"Available",3,false));
    }
    private EditText input(LinearLayout root,String hint,int type){
        EditText e=new EditText(this);e.setHint(hint);e.setInputType(type);e.setSingleLine(true);
        if(Build.VERSION.SDK_INT>=26)e.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        root.addView(e);return e;
    }
    private String extractName(String text){
        String x=text.trim();if(LaunchPolicy.validName(x))return x;
        Uri u=Uri.parse(x);String host=u.getHost(),suffix="-8765.app.github.dev";
        if(!"https".equals(u.getScheme())||host==null||u.getUserInfo()!=null||u.getPort()!=-1||!host.endsWith(suffix))return "";
        String name=host.substring(0,host.length()-suffix.length());return LaunchPolicy.validName(name)?name:"";
    }
    private void settings(){
        if(trial())return;
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        LinearLayout root=page("初回設定");
        label(root,"既存の制作アプリURLを登録。認証情報は端末内だけに保存し、GitHub公式API以外に送信しません。チャットや画像に貼らないでください。",15);
        EditText name=input(root,"制作アプリURL または Codespace名",InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_URI);
        if(config!=null)name.setText(config.name);
        EditText token=input(root,"期限付き fine-grained PAT",InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD);
        if(config!=null)token.setHint("空欄なら保存済みの認証を維持");
        CheckBox budget=new CheckBox(this);budget.setText("Codespacesの追加予算0ドル・上限超過時の利用停止を公式画面で確認しました。必要時の起動を許可します。");root.addView(budget);
        if(config!=null)budget.setChecked(config.budget);
        label(root,"対象: "+TokenVault.REPO+" / Codespaces（読み取り）と Codespaces lifecycle admin（読み書き）のみ。予算確認は本人による確認であり、アプリが請求設定を取得するわけではありません。",14);
        button(root,"公式の予算画面を開く",()->browser("https://github.com/settings/billing/budgets"));
        TextView error=label(root,"",15);
        button(root,"保存",()->{
            String n=extractName(name.getText().toString()),t=token.getText().toString().trim();
            if(t.isEmpty()&&config!=null)t=config.token;
            if(!LaunchPolicy.validName(n)||!TokenVault.validToken(t)){error.setText("URLまたは期限付きトークンを確認してください。");return;}
            try{TokenVault.Config next=new TokenVault.Config(n,t,budget.isChecked());vault.save(next);config=next;token.setText("");home("設定を保存しました。制作画面を開くを押してください。");}
            catch(Exception e){error.setText("端末の安全な保存に失敗しました。");}
        });
        button(root,"保存済み認証を消去",()->new AlertDialog.Builder(this).setTitle("端末内の認証情報だけを消去")
            .setMessage("GitHub上のトークンや会話履歴は削除しません。必要ならGitHubでトークンを失効してください。")
            .setNegativeButton("戻る",null).setPositiveButton("消去",(d,w)->{try{vault.forgetToken();config=null;token.setText("");home("端末内の認証情報を消去しました。");}catch(Exception e){error.setText("消去に失敗しました。");}}).show());
        button(root,"戻る",()->{token.setText("");home("設定を変更していません。");});
    }
    private boolean current(int id){return epoch.get()==id&&!Thread.currentThread().isInterrupted();}
    private void message(int id,String text,boolean done){runOnUiThread(()->{if(epoch.get()==id){status.setText(text);if(done)launch.setEnabled(true);}});}
    private String error(int http){
        if(http==401||http==403)return "認証・権限を確認してください。";
        if(http==402)return "無料枠・予算を確認してください。自動再送しません。";
        if(http==404)return "対象が見つかりません。公式管理画面を確認してください。";
        return "接続エラー HTTP "+http+"。自動再送しません。";
    }
    private void diagnose(){
        if(trial()||config==null)return;
        cancel();final int id=epoch.get();final TokenVault.Config c=config;
        launch.setEnabled(false);status.setText("接続診断中（起動要求なし）…");
        task=worker.submit(()->{
            try{
                CodespacesApi.Result r=new CodespacesApi().status(c);
                if(current(id))message(id,LaunchPolicy.diagnosis(c.name,r.name,TokenVault.REPO,r.repo,r.status,r.state,c.budget)
                    +"\n診断のみ。起動要求は送信していません。",true);
            }catch(Exception e){if(current(id))message(id,"診断の通信に失敗しました。起動要求は送信していません。",true);}
        });
    }
    private void begin(){
        if(trial()||config==null)return;cancel();final int id=epoch.get();final TokenVault.Config c=config;
        launch.setEnabled(false);status.setText("GitHubで状態を確認しています…");
        task=worker.submit(()->{
            long start=SystemClock.elapsedRealtime();
            LaunchSession s=new LaunchSession(c.name,TokenVault.REPO,c.budget,vault.pending(c.name),start);
            CodespacesApi api=new CodespacesApi();
            try{
                while(current(id)&&!s.expired(SystemClock.elapsedRealtime())){
                    CodespacesApi.Result r=api.status(c);if(!current(id))return;
                    LaunchPolicy.Action a=s.next(r.name,r.repo,r.status,r.state,SystemClock.elapsedRealtime(),!current(id));
                    if(a==LaunchPolicy.Action.OPEN_BROWSER){
                        vault.clearPending(c.name);runOnUiThread(()->{if(epoch.get()!=id)return;
                            status.setText("Codespaceは稼働中です。制作画面の接続はブラウザで確認してください。");
                            launch.setEnabled(true);try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(LaunchPolicy.browserUrl(c.name,System.currentTimeMillis()))));finish();}catch(Exception e){status.setText("ブラウザを開けません。");}});return;
                    }
                    if(a==LaunchPolicy.Action.STOP){
                        message(id,r.status!=200?error(r.status):"安全判定で停止しました。\n"+LaunchPolicy.diagnosis(c.name,r.name,TokenVault.REPO,r.repo,r.status,r.state,c.budget)+"\nこの判定では起動要求を送りません。",true);return;
                    }
                    if(a==LaunchPolicy.Action.START_ONCE){
                        if(!c.budget||!current(id)||!vault.markPending(c.name)){message(id,"起動要求を中止しました。",true);return;}
                        if(!current(id))return;
                        message(id,"停止中のため起動要求を送信します…",false);
                        int code=api.start(c);
                        if(!LaunchSession.acceptedStart(code)){message(id,error(code)+" 保留解除前に公式画面で状態を確認してください。",true);return;}
                    }else{message(id,"起動状態を確認中…",false);}
                    Thread.sleep(4000);
                }
                if(current(id))message(id,"確認時間の上限に達しました。公式管理画面で状態を確認してください。",true);
            }catch(InterruptedException e){Thread.currentThread().interrupt();}
            catch(Exception e){message(id,"通信または端末保存に失敗しました。自動再送しません。",true);}
        });
    }
    @Override protected void onStop(){cancel();super.onStop();}
    @Override protected void onDestroy(){cancel();worker.shutdownNow();super.onDestroy();}
}
