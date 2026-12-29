// SPDX-License-Identifier: AGPL-3.0-only
// Kubometr by Nevarielle — https://github.com/Nevarielle/Kubometr. See NOTICE for the section 7(b) attribution term.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;

sealed partial class MainWindow
{
    readonly string savedLibrary=Path.Combine(Program.Local,"library.txt");
    string libraryFolder;
    int libraryGeneration;
    Dictionary<string,string> libraryFiles=new Dictionary<string,string>();
    static string Prefix(string path){return path.TrimEnd('\\')+"\\";}
    bool InLibrary(string path){
        return !String.IsNullOrEmpty(libraryFolder) && path.StartsWith(Prefix(libraryFolder),StringComparison.OrdinalIgnoreCase);
    }
    string DefaultLibrary(){
        if(lastFolder!=null)return lastFolder;
        try{
            if(File.Exists(savedLibrary)){
                var path=File.ReadAllText(savedLibrary);
                if(Directory.Exists(path))return path;
            }
        }catch(IOException){}catch(UnauthorizedAccessException){}
        return FindFolder();
    }
    bool LibraryCommand(string data){
        if(data=="tree" || data=="refresh"){
            if(libraryFolder==null)libraryFolder=DefaultLibrary();
            if(lastFolder==null)lastFolder=libraryFolder;
            RefreshLibrary();
        }else if(data=="folder"){
            using(var dialog=new FolderBrowserDialog()){
                dialog.Description=Tr("Выбери папку со схемами Minecraft","Choose a Minecraft schematic folder");
                dialog.ShowNewFolderButton=false;
                dialog.SelectedPath=libraryFolder;
                if(dialog.ShowDialog(this)==DialogResult.OK){
                    libraryFolder=lastFolder=dialog.SelectedPath;
                    RefreshLibrary();
                    try{File.WriteAllText(savedLibrary,libraryFolder);}
                    catch(Exception ex){Notify("hint",Tr("Не удалось запомнить папку. ","Could not remember this folder. ")+ex.Message);}
                }
            }
        }else if(data=="opened" && !String.IsNullOrEmpty(pendingOpen)){
            file=pendingOpen;pendingOpen=null;
            lastFolder=Path.GetDirectoryName(file);
            if(!InLibrary(file))libraryFolder=lastFolder;
            RefreshLibrary();
        }else if(data.StartsWith("current|")){
            string path;
            if(libraryFiles.TryGetValue(data.Substring(8),out path)){
                file=path;lastFolder=Path.GetDirectoryName(file);
            }else file="";
        }else return false;
        return true;
    }
    sealed class Listing{
        public List<string> paths=new List<string>();
        public bool partial,limited;
    }
    static Listing ReadFolder(string root){
        var result=new Listing();
        var dirs=new Queue<string>();
        dirs.Enqueue(root);
        int count=1;
        while(dirs.Count!=0){
            string dir=dirs.Dequeue();
            try{
                foreach(var entry in new DirectoryInfo(dir).EnumerateFileSystemInfos()){
                    if((entry.Attributes&(FileAttributes.ReparsePoint|FileAttributes.System|FileAttributes.Hidden))!=0)continue;
                    if((entry.Attributes&FileAttributes.Directory)!=0){
                        if(++count<=20000)dirs.Enqueue(entry.FullName);
                        else result.limited=true;
                    }else if(Formats.Contains(entry.Extension,StringComparer.OrdinalIgnoreCase)){
                        if(result.paths.Count>=10000){result.limited=true;return result;}
                        result.paths.Add(entry.FullName);
                    }
                }
            }catch(UnauthorizedAccessException){result.partial=true;}
            catch(IOException){result.partial=true;}
        }
        return result;
    }
    async void RefreshLibrary(){
        // The page only receives opaque IDs and relative names. An arbitrary path
        // from a message or URL is never used as a filename.
        int revision=++libraryGeneration;
        string root=libraryFolder;
        Notify("scanning","");
        try{
            var result=await Task.Run(()=>ReadFolder(root));
            if(revision!=libraryGeneration || IsDisposed || Disposing)return;
            var next=new Dictionary<string,string>();
            string prefix=Prefix(root);
            var entries=result.paths.Select((path,i)=>{
                string id=revision+"-"+i;
                next.Add(id,path);
                return new {id,path=path.Substring(prefix.Length).Replace('\\','/')};
            }).ToArray();
            string active=InLibrary(file)?file.Substring(prefix.Length).Replace('\\','/'):"";
            string hint=result.limited?"limited":result.partial?"partial":"";
            var serializer=new JavaScriptSerializer{MaxJsonLength=16*1024*1024};
            var json=serializer.Serialize(new {kind="tree",root,active,entries,hint});
            libraryFiles=next;
            view.CoreWebView2.PostWebMessageAsJson(json);
        }catch(Exception ex){
            if(!IsDisposed&&!Disposing&&revision==libraryGeneration)Notify("treeError",ex.GetBaseException().Message);
        }
    }
}
