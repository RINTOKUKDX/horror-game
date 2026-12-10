package studio.launcher;
import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import org.json.JSONObject;
import java.security.KeyStore;
import java.nio.charset.StandardCharsets;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import java.util.Arrays;

/** Owner-entered configuration encrypted with a non-exportable Android Keystore key. */
final class TokenVault {
    static final String REPO="RINTOKUKDX/horror-game";
    private static final String ALIAS="studio-launcher-aes-v1";
    private final SharedPreferences prefs;
    TokenVault(Context ctx){prefs=ctx.getSharedPreferences("launcher_private",Context.MODE_PRIVATE);}
    static final class Config {
        final String name,token; final boolean budget;
        Config(String name,String token,boolean budget){this.name=name;this.token=token;this.budget=budget;}
    }
    private SecretKey key(boolean create) throws Exception {
        KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);
        if(!ks.containsAlias(ALIAS)){
            if(!create)throw new IllegalStateException();
            KeyGenerator gen=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
            gen.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256).setRandomizedEncryptionRequired(true).build());
            gen.generateKey();
        }
        return (SecretKey)ks.getKey(ALIAS,null);
    }
    static boolean validToken(String token){return token!=null&&token.matches("github_pat_[A-Za-z0-9_]{20,250}");}
    synchronized void save(Config c) throws Exception {
        if(!LaunchPolicy.validName(c.name)||!validToken(c.token))throw new IllegalArgumentException();
        JSONObject j=new JSONObject();j.put("name",c.name);j.put("token",c.token);j.put("budget",c.budget);
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.ENCRYPT_MODE,key(true));
        byte[] plain=j.toString().getBytes(StandardCharsets.UTF_8);
        try {
            byte[] encrypted=cipher.doFinal(plain);
            if(!prefs.edit().putString("iv",Base64.encodeToString(cipher.getIV(),Base64.NO_WRAP))
                .putString("data",Base64.encodeToString(encrypted,Base64.NO_WRAP)).commit())throw new IllegalStateException();
        }finally{Arrays.fill(plain,(byte)0);}
    }
    synchronized Config load() throws Exception {
        String data=prefs.getString("data",null);if(data==null)return null;
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE,key(false),new GCMParameterSpec(128,Base64.decode(prefs.getString("iv",""),Base64.NO_WRAP)));
        byte[] plain=cipher.doFinal(Base64.decode(data,Base64.NO_WRAP));
        try{
            JSONObject j=new JSONObject(new String(plain,StandardCharsets.UTF_8));
            Config c=new Config(j.getString("name"),j.getString("token"),j.getBoolean("budget"));
            if(!LaunchPolicy.validName(c.name)||!validToken(c.token))throw new IllegalStateException();
            return c;
        }finally{Arrays.fill(plain,(byte)0);}
    }
    synchronized boolean pending(String name){return prefs.getBoolean("pending."+name,false);}
    synchronized boolean markPending(String name){return prefs.edit().putBoolean("pending."+name,true).commit();}
    synchronized void clearPending(String name){prefs.edit().remove("pending."+name).commit();}
    synchronized void forgetToken() throws Exception {
        // Preserve pending markers even when credentials are removed.
        if(!prefs.edit().remove("data").remove("iv").commit())throw new IllegalStateException();
        KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);ks.deleteEntry(ALIAS);
    }
}
