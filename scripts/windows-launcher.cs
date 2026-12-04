using System;
using System.IO;
using System.Diagnostics;
class PurissaAdmin {
  static int Main() {
    string root=AppDomain.CurrentDomain.BaseDirectory;
    string node=Path.Combine(root,"runtime","node.exe");
    if(!File.Exists(node)) { Console.WriteLine("Extract the complete Purissa Admin ZIP before opening this launcher.");Console.ReadKey();return 1; }
    try {
      Console.WriteLine("Purissa Admin - leave this window open while editing. Close it when finished.");
      var info=new ProcessStartInfo(node,"scripts/serve-admin.mjs");info.WorkingDirectory=root;info.UseShellExecute=false;
      using(var process=Process.Start(info)){process.WaitForExit();return process.ExitCode;}
    } catch(Exception error){Console.WriteLine(error.Message);Console.ReadKey();return 1;}
  }
}
