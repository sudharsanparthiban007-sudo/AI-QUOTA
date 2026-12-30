using System;
using System.IO;
using System.Text;
using System.Diagnostics;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
class LimitlyHost {
 static int Main(string[] args){
  try {
   string dir=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Limitly");
   Directory.CreateDirectory(dir);
   if(args.Length>=1 && Regex.IsMatch(args[0],@"^chrome-extension://[a-p]{32}/$")){
    string root=AppDomain.CurrentDomain.BaseDirectory;
    string runtime=File.ReadAllText(Path.Combine(root,"node.path")).Trim();
    if(!Path.IsPathRooted(runtime)||!File.Exists(runtime))return 2;
    var info=new ProcessStartInfo(runtime,"native.js "+args[0]+" \""+Path.Combine(dir,"bridge.json")+"\"");
    info.WorkingDirectory=root;
    info.UseShellExecute=false;
    info.CreateNoWindow=true;
    info.RedirectStandardInput=true;
    info.RedirectStandardOutput=true;
    var reader=new BinaryReader(Console.OpenStandardInput());
    int n=reader.ReadInt32();
    if(n<=0||n>2048)return 3;
    byte[] payload=reader.ReadBytes(n);
    if(payload.Length!=n)return 3;
    using(var process=Process.Start(info)){
     var writer=new BinaryWriter(process.StandardInput.BaseStream);
     writer.Write(n);writer.Write(payload);writer.Flush();
     process.StandardInput.Close();
     if(!process.WaitForExit(8000)){process.Kill();return 4;}
     process.StandardOutput.BaseStream.CopyTo(Console.OpenStandardOutput());
     return process.ExitCode;
    }
   }
   if(args.Length!=2||!Regex.IsMatch(args[0],"^[a-f0-9]{64}$"))return 2;
   string path=Path.Combine(dir,args[0]+".dpapi");
   var scope=DataProtectionScope.CurrentUser;
   switch(args[1]){
    case "save":
     byte[] data=Encoding.UTF8.GetBytes(Console.In.ReadToEnd());
     if(data.Length<10||data.Length>512)return 3;
     File.WriteAllBytes(path,ProtectedData.Protect(data,null,scope));break;
    case "read":Console.Write(Encoding.UTF8.GetString(ProtectedData.Unprotect(File.ReadAllBytes(path),null,scope)));break;
    case "clear":File.Delete(path);break;
    default:return 2;
   }
   return 0;
  }catch{return 1;}
 }
}
