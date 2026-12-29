// SPDX-License-Identifier: AGPL-3.0-only
// Kubometr by Nevarielle — https://github.com/Nevarielle/Kubometr. See NOTICE for the section 7(b) attribution term.
using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;

sealed partial class MainWindow
{
    // Only expose selected models, sprites and labels from installed clients.
    // The viewer cannot supply a path and no class from a JAR is executed.
    static readonly Regex ResourceName=new Regex(
        @"^assets/minecraft/(?:(?:blockstates|models/block)/[\w.-]+\.json|textures/block/[\w.-]+\.png|textures/item/\w*lantern\.png)$");
    static Dictionary<string,string> RussianNames(string root,string jar,JavaScriptSerializer json){
        var labels=new Dictionary<string,string>();
        try{
            dynamic manifest=json.DeserializeObject(File.ReadAllText(Path.ChangeExtension(jar,".json")));
            string id=manifest["assetIndex"]["id"];
            if(!Regex.IsMatch(id,@"^[\w.-]+$"))return labels;
            string assets=Path.Combine(root,"assets");
            dynamic index=json.DeserializeObject(File.ReadAllText(Path.Combine(assets,"indexes",id+".json")));
            string hash=index["objects"]["minecraft/lang/ru_ru.json"]["hash"];
            if(!Regex.IsMatch(hash,@"^[a-f0-9]{40}$"))return labels;
            string path=Path.Combine(assets,"objects",hash.Substring(0,2),hash);
            foreach(var kv in json.Deserialize<Dictionary<string,string>>(File.ReadAllText(path)))
                if(kv.Key.StartsWith("block.minecraft."))labels[kv.Key]=kv.Value;
        }catch(Exception){ /* The language pack is optional. */ }
        return labels;
    }
    static Stream LocalResources(){
        var candidates=new List<Tuple<Version,string,string>>();
        foreach(var root in new[]{Path.Combine(Curse,"Install"),Vanilla}){
            var versions=Path.Combine(root,"versions");
            if(!Directory.Exists(versions))continue;
            try{
                foreach(var dir in Directory.EnumerateDirectories(versions)){
                    string id=Path.GetFileName(dir),jar=Path.Combine(dir,id+".jar");
                    Version version;
                    if(Version.TryParse(id,out version)&&File.Exists(jar))candidates.Add(Tuple.Create(version,root,jar));
                }
            }catch(IOException){}catch(UnauthorizedAccessException){}
        }
        foreach(var entry in candidates.OrderByDescending(x=>x.Item1)){
            try{
                using(var input=File.OpenRead(entry.Item3))
                using(var jar=new ZipArchive(input,ZipArchiveMode.Read)){
                    if(jar.GetEntry("assets/minecraft/textures/block/stone_bricks.png")==null)continue;
                    var result=new MemoryStream();
                    using(var pack=new ZipArchive(result,ZipArchiveMode.Create,true)){
                        long total=0;
                        foreach(var resource in jar.Entries){
                            if(!ResourceName.IsMatch(resource.FullName))continue;
                            total+=resource.Length;
                            if(resource.Length>4194304 || total>180*1024*1024)throw new InvalidDataException();
                            using(var src=resource.Open())
                            using(var dst=pack.CreateEntry(resource.FullName,CompressionLevel.NoCompression).Open())
                                src.CopyTo(dst);
                        }
                        var json=new JavaScriptSerializer{MaxJsonLength=24*1024*1024};
                        var lang=RussianNames(entry.Item2,entry.Item3,json);
                        using(var meta=new StreamWriter(pack.CreateEntry("kubometr.json").Open()))
                            meta.Write(json.Serialize(new {version=entry.Item1.ToString(),lang}));
                    }
                    result.Position=0;
                    return result;
                }
            }catch(IOException){}catch(InvalidDataException){}catch(UnauthorizedAccessException){}
        }
        return null;
    }
}
