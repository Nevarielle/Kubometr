// SPDX-License-Identifier: AGPL-3.0-only
// Kubometr by Nevarielle — https://github.com/Nevarielle/Kubometr. See NOTICE for the section 7(b) attribution term.
using System;
using System.IO;
using System.Linq;
using System.Text;
using System.Reflection;
using System.Drawing;
using System.Windows.Forms;
using System.Runtime.InteropServices;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("Kubometr")]
[assembly: AssemblyDescription("3D schematic viewer and editor for Minecraft Java Edition")]
[assembly: AssemblyCopyright("Copyright (C) 2026 Nevarielle")]
[assembly: AssemblyVersion("1.5.0.0")]
internal static class Program
{
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    internal static readonly string Local = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Kubometr");
    internal static byte[] Bytes(string name)
    {
        using(var s=Assembly.GetExecutingAssembly().GetManifestResourceStream(name))
        using(var b=new MemoryStream()){s.CopyTo(b);return b.ToArray();}
    }
    static Assembly Resolve(object sender, ResolveEventArgs e)
    {
        string id=new AssemblyName(e.Name).Name;
        if(id=="Microsoft.Web.WebView2.Core" || id=="Microsoft.Web.WebView2.WinForms")
            return Assembly.Load(Bytes(id));
        return null;
    }
    [STAThread]
    static void Main(string[] args)
    {
        AppDomain.CurrentDomain.AssemblyResolve+=Resolve;
        try{
            SetProcessDPIAware();
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Start(args.Length>0?args[0]:null);
        }
        catch(Exception e){MessageBox.Show(e.GetBaseException().Message,"Kubometr",MessageBoxButtons.OK,MessageBoxIcon.Error);}
    }
    [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.NoInlining)]
    static void Start(string file)
    {
        string dir=Path.Combine(Local,"runtime-3537.50");
        Directory.CreateDirectory(dir);
        string dll=Path.Combine(dir,"WebView2Loader.dll");
        byte[] embedded=Bytes("Loader");
        if(!File.Exists(dll) || !File.ReadAllBytes(dll).SequenceEqual(embedded))
            File.WriteAllBytes(dll,embedded);
        CoreWebView2Environment.SetLoaderDllFolderPath(dir);
        Application.Run(new MainWindow(file));
    }
}
sealed partial class MainWindow:Form
{
    const string Home="https://kubometr.local/";
    static readonly string Profile=Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
    static readonly string Curse=Path.Combine(Profile,"curseforge","minecraft");
    static readonly string Vanilla=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),".minecraft");
    static readonly string[] Formats={".litematic",".schem",".schematic"};
    WebView2 view=new WebView2();
    CoreWebView2Environment environment;
    string file="", lastFolder, savePath, pendingOpen;
    bool dirty,russian;
    string Tr(string ru,string en){return russian?ru:en;}
    public MainWindow(string name)
    {
        Text="Kubometr";
        Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        BackColor=Color.FromArgb(22,25,31);
        var area=Screen.PrimaryScreen.WorkingArea;
        StartPosition=FormStartPosition.CenterScreen;
        MinimumSize=new Size(Math.Min(area.Width,900),Math.Min(area.Height,640));
        Size=new Size(Math.Min(1510,(int)(area.Width*.9)),Math.Min(990,(int)(area.Height*.92)));
        if(area.Width<=1450 || area.Height<880)WindowState=FormWindowState.Maximized;
        if(IsScheme(name))file=Path.GetFullPath(name);
        if(file!="")lastFolder=Path.GetDirectoryName(file);
        if(Directory.Exists(name))libraryFolder=lastFolder=Path.GetFullPath(name);
        view.Dock=DockStyle.Fill;
        view.DefaultBackgroundColor=BackColor;
        Controls.Add(view);
        Shown+=Init;
        FormClosing+=(s,e)=>{
            if(dirty && e.CloseReason==CloseReason.UserClosing &&
                MessageBox.Show(this,Tr("Закрыть программу без сохранения правок?","Close without saving your changes?"),Tr("Кубометр","Kubometr"),MessageBoxButtons.YesNo,MessageBoxIcon.Warning,MessageBoxDefaultButton.Button2)!=DialogResult.Yes)
                e.Cancel=true;
        };
    }
    static bool IsScheme(string path){
        return !String.IsNullOrEmpty(path) && Formats.Contains(Path.GetExtension(path).ToLowerInvariant()) && File.Exists(path);
    }
    string FindFolder()
    {
        try{
            string root=Path.Combine(Curse,"Instances");
            if(Directory.Exists(root)){
                var candidate=Directory.EnumerateDirectories(root).Select(x=>Path.Combine(x,"schematics"))
                    .Where(Directory.Exists).OrderByDescending(Directory.GetLastWriteTime).FirstOrDefault();
                if(candidate!=null)return candidate;
            }
        }catch(IOException){}catch(UnauthorizedAccessException){}
        string normal=Path.Combine(Vanilla,"schematics");
        return Directory.Exists(normal)?normal:Path.Combine(Profile,"Downloads");
    }
    async void Init(object sender,EventArgs e)
    {
        try{
            environment=await CoreWebView2Environment.CreateAsync(null,Path.Combine(Program.Local,"View"),null);
            await view.EnsureCoreWebView2Async(environment);
            var browser=view.CoreWebView2;
            browser.Settings.AreDevToolsEnabled=false;
            browser.Settings.AreBrowserAcceleratorKeysEnabled=false;
            browser.Settings.AreDefaultContextMenusEnabled=false;
            browser.Settings.IsStatusBarEnabled=false;
            browser.Settings.IsZoomControlEnabled=false;
            browser.Settings.IsPinchZoomEnabled=false;
            browser.Settings.IsPasswordAutosaveEnabled=false;
            browser.Settings.IsGeneralAutofillEnabled=false;
            browser.AddWebResourceRequestedFilter("*",CoreWebView2WebResourceContext.All,CoreWebView2WebResourceRequestSourceKinds.All);
            browser.WebResourceRequested+=Resource;
            browser.NavigationStarting+=(s,a)=>{if(a.Uri!=Home)a.Cancel=true;};
            browser.NewWindowRequested+=(s,a)=>a.Handled=true;
            browser.DocumentTitleChanged+=(s,a)=>Text=browser.DocumentTitle;
            browser.WebMessageReceived+=(s,a)=>{
                if(a.Source!=Home)return;
                string data=a.TryGetWebMessageAsString();
                // Native modal dialogs run outside the WebView2 event callback.
                BeginInvoke((Action)(()=>Receive(data)));
            };
            browser.Navigate(Home);
        }
        catch(Exception ex){
            MessageBox.Show(this,"Could not start WebView2. Open Kubometr.html in Chrome or Edge.\nОткрой Kubometr.html в Chrome или Edge.\n\n"+ex.GetBaseException().Message,Text,MessageBoxButtons.OK,MessageBoxIcon.Error);
            Close();
        }
    }
    static string Escape(string s){return Uri.EscapeDataString(s??"");}
    void Resource(object sender,CoreWebView2WebResourceRequestedEventArgs e){
        string uri=e.Request.Uri,mime="application/octet-stream";
        Stream body=null;
        if(uri==Home){
            mime="text/html; charset=utf-8";body=new MemoryStream(Program.Bytes("UI"));
        }else if(uri==Home+"client"){
            body=LocalResources();
            if(body==null){e.Response=environment.CreateWebResourceResponse(null,204,"No Content","Cache-Control: no-store");return;}
        }else if(uri==Home+"env"){
            string info=Escape(Path.GetFileName(file));
            mime="text/plain; charset=utf-8";body=new MemoryStream(Encoding.UTF8.GetBytes(info));
        }else{
            string path=null;
            if(uri==Home+"file")path=file;
            else if(uri==Home+"chosen")path=pendingOpen;
            else if(uri.StartsWith(Home+"library/",StringComparison.Ordinal))
                libraryFiles.TryGetValue(uri.Substring((Home+"library/").Length),out path);
            try{
                if(IsScheme(path)&&new FileInfo(path).Length<=256*1024*1024)body=File.OpenRead(path);
            }catch(IOException){}catch(UnauthorizedAccessException){}
        }
        e.Response=body==null?environment.CreateWebResourceResponse(null,404,"Not Found",""):
            environment.CreateWebResourceResponse(body,200,"OK","Content-Type: "+mime+"\r\nCache-Control: no-store");
    }
    void Notify(string key,string text){view.CoreWebView2.PostWebMessageAsString(key+"|"+Escape(text));}
    void Receive(string data)
    {
        try{
            if(data.StartsWith("dirty|")){dirty=data=="dirty|1";return;}
            if(data.StartsWith("lang|")){russian=data=="lang|ru";return;}
            if(LibraryCommand(data))return;
            if(data=="open"){
                using(var dialog=new OpenFileDialog()){
                    dialog.Filter=Tr("Схемы Minecraft","Minecraft schematics")+"|*.litematic;*.schem;*.schematic|Litematica|*.litematic|"+Tr("WorldEdit и MCEdit","WorldEdit and MCEdit")+"|*.schem;*.schematic";
                    dialog.Title=Tr("Открыть схему","Open schematic");dialog.InitialDirectory=lastFolder??FindFolder();
                    if(dialog.ShowDialog(this)==DialogResult.OK && IsScheme(dialog.FileName)){
                        pendingOpen=dialog.FileName;Notify("load",Path.GetFileName(pendingOpen));
                    }
                }
                return;
            }
            // Only a path approved in our own native dialog can receive bytes, once.
            if(data.StartsWith("write|")){
                string approved=savePath;
                savePath=null;
                if(String.IsNullOrEmpty(approved))throw new IOException(Tr("Не выбрано место сохранения.","No save location selected."));
                var bytes=Convert.FromBase64String(data.Substring(6));
                using(var output=File.Open(approved,FileMode.CreateNew,FileAccess.Write,FileShare.None))
                    output.Write(bytes,0,bytes.Length);
                lastFolder=Path.GetDirectoryName(approved);
                Notify("saved",Path.GetFileName(approved));
                if(IsScheme(approved)&&InLibrary(approved))RefreshLibrary();
                return;
            }
            if(!data.StartsWith("choose|"))return;
            savePath=null;
            var filename=Path.GetFileName(Uri.UnescapeDataString(data.Substring(7)));
            var ext=Path.GetExtension(filename).ToLowerInvariant();
            if(!Formats.Contains(ext) && ext!=".csv")throw new IOException(Tr("Неизвестный тип файла.","Unknown file type."));
            using(var dialog=new SaveFileDialog()){
                dialog.Title=Tr("Сохранить новую копию","Save a new copy");dialog.FileName=filename;
                dialog.Filter=(ext==".csv"?Tr("Список материалов","Material list"):Tr("Схема Minecraft","Minecraft schematic"))+"|*"+ext;
                dialog.DefaultExt=ext.Substring(1);dialog.AddExtension=true;dialog.InitialDirectory=lastFolder??FindFolder();
                dialog.OverwritePrompt=false;
                while(dialog.ShowDialog(this)==DialogResult.OK){
                    string path=dialog.FileName;
                    if(File.Exists(path) || Path.GetExtension(path).ToLowerInvariant()!=ext){
                        MessageBox.Show(this,Tr("Выбери новое имя с расширением "+ext+". Существующие файлы не перезаписываются.","Choose a new name ending in "+ext+". Existing files cannot be overwritten."),Text,MessageBoxButtons.OK,MessageBoxIcon.Information);continue;
                    }
                    savePath=path;Notify("chosen",Path.GetFileName(path));return;
                }
                Notify("cancel","");
            }
        }catch(Exception e){savePath=null;Notify("error",e.GetBaseException().Message);}
    }
}
