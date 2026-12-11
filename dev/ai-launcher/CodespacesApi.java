package studio.launcher;
import java.io.InputStream;
import java.io.ByteArrayOutputStream;
import java.net.URL;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;
import java.nio.charset.StandardCharsets;

/** Fixed GitHub API host, no redirects, no response/error-body logging. */
final class CodespacesApi {
    static final class Result {
        final int status;final String name,repo,state;
        Result(int status,String name,String repo,String state){this.status=status;this.name=name;this.repo=repo;this.state=state;}
    }
    private HttpsURLConnection open(TokenVault.Config c,boolean start)throws Exception{
        if(!TokenVault.validToken(c.token))throw new IllegalArgumentException();
        URL url=new URL("https://api.github.com"+LaunchPolicy.apiPath(c.name)+(start?"/start":""));
        HttpsURLConnection conn=(HttpsURLConnection)url.openConnection();
        conn.setInstanceFollowRedirects(false);conn.setUseCaches(false);
        conn.setConnectTimeout(5000);conn.setReadTimeout(8000);
        conn.setRequestMethod(start?"POST":"GET");
        conn.setRequestProperty("Accept","application/vnd.github+json");
        conn.setRequestProperty("X-GitHub-Api-Version","2026-03-10");
        conn.setRequestProperty("User-Agent","Studio-Launcher/"+LaunchPolicy.VERSION);
        conn.setRequestProperty("Authorization","Bearer "+c.token);
        return conn;
    }
    Result status(TokenVault.Config c)throws Exception{
        HttpsURLConnection conn=open(c,false);
        try {
            int code=conn.getResponseCode();if(code!=200)return new Result(code,null,null,null);
            try(InputStream in=conn.getInputStream();ByteArrayOutputStream bytes=new ByteArrayOutputStream()){
                byte[] buf=new byte[4096];int n;long begin=System.nanoTime();
                while((n=in.read(buf))!=-1){
                    if(bytes.size()+n>262144||System.nanoTime()-begin>10000000000L||Thread.currentThread().isInterrupted())
                        throw new java.io.IOException();
                    bytes.write(buf,0,n);
                }
                JSONObject j=new JSONObject(new String(bytes.toByteArray(),StandardCharsets.UTF_8));
                return new Result(code,j.getString("name"),j.getJSONObject("repository").getString("full_name"),j.getString("state"));
            }
        }finally{conn.disconnect();}
    }
    int start(TokenVault.Config c)throws Exception{
        HttpsURLConnection conn=open(c,true);
        try{
            conn.setDoOutput(true);conn.setFixedLengthStreamingMode(0);
            conn.getOutputStream().close();return conn.getResponseCode();
        }finally{conn.disconnect();}
    }
}
