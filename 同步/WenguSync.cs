using System;
using System.IO;
using System.Text;
using System.Linq;
using System.Collections.Generic;
using System.Diagnostics;
using System.Net;
using System.Net.Http;
using System.Net.Sockets;
using System.Net.NetworkInformation;
using System.Security.Cryptography;
using System.Threading;
using System.Web.Script.Serialization;
using Microsoft.Win32;

internal static class WenguSync {
    const string Target = "https://example.invalid/desktop-sync";
    static readonly string Dir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\');
    static readonly string Root = Path.GetDirectoryName(Dir);
    static readonly string StatePath = Path.Combine(Dir, "wengu-status.json");
    static readonly string Log = Path.Combine(Dir, "wengu-sync.log");
    static readonly UTF8Encoding Utf8 = new UTF8Encoding(false,true);
    static readonly JavaScriptSerializer Json = new JavaScriptSerializer();
    static readonly AutoResetEvent Wake = new AutoResetEvent(false);
    static string stage, lastSuccess, kind;
    static int failures;
    static bool signalEnabled;
    static void Signal(){ if(signalEnabled) Wake.Set(); }
    static string Now(){return DateTimeOffset.Now.ToString("o");}
    static void Report(string result, int seconds, object counts) {
        var info = new {time=Now(), mode=kind, result=result, stage=stage, lastSuccess=lastSuccess,
                        failures=failures, nextSeconds=seconds, counts=counts};
        string s = Json.Serialize(info);
        try {
            File.WriteAllText(StatePath+".new", s+Environment.NewLine, Utf8);
            if (File.Exists(StatePath)) File.Replace(StatePath+".new",StatePath,null);
            else File.Move(StatePath+".new",StatePath);
        } catch(IOException) {}
        try {
            if (File.Exists(Log) && new FileInfo(Log).Length>512000) {
                File.Copy(Log, Log+".1", true);
                File.WriteAllText(Log, "", Utf8);
            }
            File.AppendAllText(Log, s+Environment.NewLine, Utf8);
        } catch(IOException) {}
    }
    // No command line secrets, shell or browser. Only the two local pipe endpoints carry study data.
    static string Apply(string input) {
        stage="apply";
        var psi=new ProcessStartInfo(Path.Combine(Root,"node.exe"),
            "--no-warnings \""+Path.Combine(Dir,"wengu.cjs")+"\"");
        psi.WorkingDirectory=Dir;
        psi.UseShellExecute=false;
        psi.CreateNoWindow=true;
        psi.RedirectStandardInput=psi.RedirectStandardOutput=psi.RedirectStandardError=true;
        psi.StandardOutputEncoding=Utf8;
        psi.EnvironmentVariables.Remove("NODE_OPTIONS");
        psi.EnvironmentVariables.Remove("NODE_PATH");
        using(var p=Process.Start(psi)){
            try {
                var output=p.StandardOutput.ReadToEndAsync();
                var errors=p.StandardError.ReadToEndAsync();
                if (input!=null){
                    byte[] bytes=Utf8.GetBytes(input);
                    if(!p.StandardInput.BaseStream.WriteAsync(bytes,0,bytes.Length).Wait(25000))throw new TimeoutException();
                }
                p.StandardInput.Close();
                if(!p.WaitForExit(90000)||!output.Wait(5000)||!errors.Wait(5000))throw new TimeoutException();
                if(p.ExitCode!=0||output.Result.Length==0||output.Result.Length>50000000)throw new InvalidDataException();
                return output.Result;
            } finally {if(!p.HasExited)p.Kill();}
        }
    }
    static string Send(string body,bool offline){
        stage="device";
        byte[] raw=ProtectedData.Unprotect(File.ReadAllBytes(Path.Combine(Dir,"device.bin")),null,DataProtectionScope.CurrentUser);
        string[] cred=Utf8.GetString(raw).Split('\n');
        Array.Clear(raw,0,raw.Length);
        if(cred.Length!=2)throw new InvalidDataException();
        string time=((DateTime.UtcNow.Ticks-621355968000000000L)/10000).ToString(System.Globalization.CultureInfo.InvariantCulture);
        string sig;
        using(var key=CngKey.Import(Convert.FromBase64String(cred[1]),CngKeyBlobFormat.EccPrivateBlob))
        using(var ec=new ECDsaCng(key)){
            ec.HashAlgorithm=CngAlgorithm.Sha256;
            sig=Convert.ToBase64String(ec.SignData(Utf8.GetBytes("PonySync/v1 POST /desktop-sync\n"+time+"\n"+body)));
        }
        stage="network";
        // In verification mode reserve an unlistened loopback port for this request only.
        using(var closed=offline?new Socket(AddressFamily.InterNetwork,SocketType.Stream,ProtocolType.Tcp):null)
        using(var handler=new HttpClientHandler { AllowAutoRedirect=false, UseCookies=false }){
            if(offline){
                closed.ExclusiveAddressUse=true;
                closed.Bind(new IPEndPoint(IPAddress.Loopback,0));
                handler.Proxy=new WebProxy("http://127.0.0.1:"+((IPEndPoint)closed.LocalEndPoint).Port);
            }
            using(var client=new HttpClient(handler)){
                client.Timeout=TimeSpan.FromSeconds(55);
                client.MaxResponseContentBufferSize=50000000;
                client.DefaultRequestHeaders.Add("OAI-Sites-Authorization","Bearer "+cred[0]);
                client.DefaultRequestHeaders.Add("x-pony","1");
                client.DefaultRequestHeaders.Add("x-pony-time",time);
                client.DefaultRequestHeaders.Add("x-pony-signature",sig);
                using(var payload=new StringContent(body,Utf8,"application/json"))
                using(var r=client.PostAsync(Target,payload).GetAwaiter().GetResult()){
                    stage="HTTP-"+((int)r.StatusCode);
                    if(r.StatusCode!=HttpStatusCode.OK||r.Content.Headers.ContentType==null||
                        !string.Equals(r.Content.Headers.ContentType.MediaType,"application/json",StringComparison.OrdinalIgnoreCase))
                        throw new InvalidDataException();
                    return r.Content.ReadAsStringAsync().GetAwaiter().GetResult();
                }
            }
        }
    }
    static Dictionary<string,object> Sync(bool offline){
        const string local="{\"format\":\"WenguMirror1\"}";
        string result=Send(local,offline);
        var counts=Json.Deserialize<Dictionary<string,object>>(Apply(result));
        if(!counts.ContainsKey("cloudTime")||!counts.ContainsKey("points"))throw new InvalidDataException();
        return counts;
    }
    static int Run(){
        try{
            var prev=Json.Deserialize<Dictionary<string,object>>(File.ReadAllText(StatePath,Utf8));
            DateTimeOffset t;
            if(DateTimeOffset.TryParse(prev["lastSuccess"] as string,out t))lastSuccess=t.ToString("o");
        } catch {}
        ServicePointManager.SecurityProtocol=SecurityProtocolType.Tls12;
        bool loop=kind=="background", test=kind=="--verify-recovery", failedOffline=false;
        if(loop){
            try{ NetworkChange.NetworkAvailabilityChanged+=(s,e)=>{if(e.IsAvailable)Signal();}; }catch{}
            try{ NetworkChange.NetworkAddressChanged+=(s,e)=>Signal(); }catch{}
            try{ SystemEvents.PowerModeChanged+=(s,e)=>{if(e.Mode==PowerModes.Resume)Signal();}; }catch{}
        }
        for(int attempt=1;;attempt++){
            int seconds;
            bool offline=test&&attempt==1;
            try{
                var counts=Sync(offline);
                if(offline||(test&&!failedOffline))return 4;
                failures=0;lastSuccess=Now();stage="done";
                seconds=loop?300:0;
                Report("ok",seconds,counts);
                if(!loop)return 0;
            }catch(Exception ex){
                ++failures;
                if(offline&&stage=="network"&&ex is HttpRequestException)failedOffline=true;
                seconds=Math.Min(120,10<<Math.Min(failures-1,4));
                bool retry=loop||(failedOffline&&attempt==1);
                Report(ex.GetType().Name,retry?seconds:0,null);
                if(!retry)return 1;
            }
            signalEnabled=true;
            if(Wake.WaitOne(seconds*1000))Thread.Sleep(3000);
            signalEnabled=false;
            Wake.Reset();
        }
    }
    static int Main(string[] args) {
        if(args.Length>1 || (args.Length==1 && args[0]!="--once" && args[0]!="--verify-recovery"))return 2;
        kind=args.Length==0?"background":args[0];
        try{
            FileStream guard;
            try { guard=File.Open(Path.Combine(Dir,"wengu.lock"),FileMode.OpenOrCreate,FileAccess.ReadWrite,FileShare.None); }
            catch(IOException ex){ if((ex.HResult&65535)==32)return args.Length==0?0:3; throw; }
            using(guard){return Run();}
        }catch {return 5;}
    }
}
