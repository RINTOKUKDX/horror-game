package studio.launcher;

/** Pure decision layer. No network, credentials, storage or Android dependency. */
public final class LaunchPolicy {
    public static final String VERSION = "0.2.3";
    public enum Action { OPEN_BROWSER, START_ONCE, WAIT, STOP }
    public static boolean validName(String name) {
        return name != null && name.length() <= 128 && name.matches("[a-z0-9]+(?:-[a-z0-9]+)+");
    }
    public static Action decide(String expectedName, String actualName,
            String expectedRepo, String actualRepo, int status, String state,
            boolean budgetVerified, boolean startSent) {
        if (!validName(expectedName) || !expectedName.equals(actualName)
                || expectedRepo == null || expectedRepo.isEmpty()
                || !expectedRepo.equalsIgnoreCase(actualRepo) || status != 200 || state == null)
            return Action.STOP;
        switch (state) {
            case "Available": return Action.OPEN_BROWSER;
            case "Shutdown": return !budgetVerified ? Action.STOP : startSent ? Action.WAIT : Action.START_ONCE;
            case "Starting": case "ShuttingDown": return Action.WAIT;
            default: return Action.STOP;
        }
    }
    /** Fixed, non-secret labels only; never echo an arbitrary API string. */
    public static String safeState(String state) {
        if (state == null) return "Missing";
        switch (state) {
            case "Unknown": case "Created": case "Queued": case "Provisioning":
            case "Available": case "Awaiting": case "Unavailable": case "Deleted":
            case "Moved": case "Shutdown": case "Archived": case "Starting":
            case "ShuttingDown": case "Failed": case "Exporting": case "Updating":
            case "Rebuilding": return state;
            default: return "Unrecognized";
        }
    }
    public static String diagnosis(String expectedName, String actualName,
            String expectedRepo, String actualRepo, int status, String state,
            boolean budgetVerified) {
        if (status != 200) return "HTTP " + status;
        boolean nameOk=validName(expectedName)&&expectedName.equals(actualName);
        boolean repoOk=expectedRepo!=null&&!expectedRepo.isEmpty()&&expectedRepo.equalsIgnoreCase(actualRepo);
        return "HTTP 200 / 対象名: "+(nameOk?"一致":"不一致")
            +" / リポジトリ: "+(repoOk?"一致":"不一致")
            +" / 状態: "+safeState(state)
            +" / 予算確認: "+(budgetVerified?"済":"未");
    }
    public static String apiPath(String name) {
        if (!validName(name)) throw new IllegalArgumentException("Invalid Codespace name");
        return "/user/codespaces/" + name;
    }
    public static String browserUrl(String name, long nonce) {
        if (!validName(name)) throw new IllegalArgumentException("Invalid Codespace name");
        return "https://" + name + "-8765.app.github.dev/?t=" + nonce;
    }
    private LaunchPolicy() {}
}
