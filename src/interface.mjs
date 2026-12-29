// SPDX-License-Identifier: AGPL-3.0-only
// Kubometr by Nevarielle — https://github.com/Nevarielle/Kubometr. See NOTICE for the section 7(b) attribution term.
import {tr,locale} from './language.mjs';

const labels={
  "Кубометр": "Kubometr",
  "Панель схем (Ctrl+B)": "Schematic browser (Ctrl+B)",
  "Язык интерфейса": "Interface language",
  "Задать имя копии (F2)": "Name a copy (F2)",
  "Отменить (Ctrl+Z)": "Undo (Ctrl+Z)",
  "Повторить (Ctrl+Y)": "Redo (Ctrl+Y)",
  "Открыть": "Open",
  "Сохранить копию": "Save a copy",
  "Файлы проекта": "Project files",
  "Схемы": "Schematics",
  "Показывать миниатюры построек": "Show building previews",
  "Обновить список файлов": "Refresh file list",
  "Свернуть панель (Ctrl+B)": "Hide browser (Ctrl+B)",
  "Выбрать папку со схемами": "Choose a schematic folder",
  "Выбрать папку": "Choose folder",
  "Найти схему": "Find a schematic",
  "Поиск схем": "Search schematics",
  "Список схем": "Schematic list",
  "Ширина панели схем": "Schematic browser width",
  "Потяни для изменения ширины. Двойной щелчок сбрасывает ширину.": "Drag to resize. Double-click to reset the width.",
  "Изометрия": "Isometric",
  "Переключить проекцию (P)": "Switch projection (P)",
  "Сетка (G)": "Grid (G)",
  "Сверху": "Top",
  "Спереди": "Front",
  "Справа": "Right",
  "Сзади": "Back",
  "Слева": "Left",
  "Вписать в окно (F)": "Fit to view (F)",
  "Приблизить": "Zoom in",
  "Отдалить": "Zoom out",
  "Вращать": "Rotate",
  "Сдвигать": "Pan",
  "Масштаб": "Zoom",
  "Заменить": "Replace",
  "Снять выбор": "Clear selection",
  "Просмотр": "View",
  "Правка": "Edit",
  "Размер": "Size",
  "Блоков": "Blocks",
  "Слои": "Layers",
  "Все": "All",
  "До слоя": "Up to",
  "Один": "Single",
  "Диапазон": "Range",
  "Начало ниже": "Lower the first layer",
  "Нижний слой": "First layer",
  "Начало выше": "Raise the first layer",
  "Начало": "Start",
  "На слой ниже (↓)": "Layer down (↓)",
  "Слой": "Layer",
  "На слой выше (↑)": "Layer up (↑)",
  "Высота Y": "Y level",
  "По слоям": "Play layers",
  "Материалы": "Materials",
  "Показать все": "Show all",
  "Список видимых материалов в CSV": "Export visible materials to CSV",
  "Найти блок": "Find a block",
  "Поиск материалов": "Search materials",
  "Замена": "Replace",
  "Обрезка": "Crop",
  "Что заменить": "Block to replace",
  "На какой блок": "Replace with",
  "Например, stone": "For example, stone",
  "Воздух": "Air",
  "Камень": "Stone",
  "Доски": "Planks",
  "Где заменить": "Apply to",
  "Во всей схеме": "Entire schematic",
  "На видимых слоях": "Visible layers",
  "Выбранный блок": "Selected block",
  "Сохранить совместимые свойства": "Keep compatible properties",
  "Только это состояние блока": "Match this block state only",
  "Удалить выбранный блок": "Delete selected block",
  "Выбирай блок щелчком в 3D. Можно ввести ID со свойствами, например": "Click a block in 3D to select it. You can enter a block ID with properties, such as",
  ". Воздух удаляет блоки вместе с их содержимым.": ". Replacing blocks with air also removes their contents.",
  "В копии останется область внутри рамки. Координаты считаются от нуля, обе границы входят в выделение.": "The copy will keep the area inside the box. Coordinates start at zero and include both endpoints.",
  "От": "From",
  "До": "To",
  "Два угла": "Pick corners",
  "Взять слои": "Use layers",
  "Убрать пустые края": "Trim empty space",
  "Сбросить": "Reset",
  "Новый размер": "New size",
  "Обрезать по рамке": "Crop to selection",
  "Правки можно отменить до открытия другого файла. Сохраняется отдельная копия.": "You can undo edits until you open another file. Saving creates a separate copy.",
  "Подготовка": "Preparing",
  "Выбрать другой набор текстур ZIP или клиент Minecraft JAR": "Choose a resource pack ZIP or Minecraft client JAR",
  "Встроенные текстуры": "Default textures",
  "Вернуть исходные текстуры": "Restore default textures",
  "Справка": "Help",
  "Перетащи схему сюда": "Drop a schematic here",
  "Запуск 3D…": "Starting 3D viewer…",
  "Закрыть": "Close",
  "Имя файла": "File name",
  "Формат файла": "File format",
  "Отмена": "Cancel",
  "Сохранить": "Save",
  "Как пользоваться": "Using Kubometr",
  "ЛКМ / ПКМ": "Left / Right drag",
  "Вращение / перемещение камеры": "Rotate / Pan",
  "Колесо": "Mouse wheel",
  "Приблизить или отдалить": "Zoom in or out",
  "Щелчок": "Click",
  "Выбрать блок и узнать координаты": "Select a block and see its coordinates",
  "↑ ↓ / Shift + колесо": "↑ ↓ / Shift + wheel",
  "Перейти на слой выше или ниже": "Move up or down a layer",
  "Выбрать ракурс / вписать в экран": "Choose a view / Fit to view",
  "Проекция / сетка": "Projection / Grid",
  "Отменить / повторить": "Undo / Redo",
  "Открыть / сохранить копию": "Open / Save a copy",
  "Снять выделение или выйти из выбора углов": "Clear selection or cancel corner picking",
  "Открыть пример": "Open example",
  "Продолжить": "Continue",
  "Лицензия и уведомления": "License and third-party notices",
  "Выбери папку в панели «Схемы» слева. Поиск учитывает имена файлов и вложенных папок. Ctrl + B скрывает и открывает панель. Можно также перетащить файл в окно. Все операции выполняются на этом компьютере.": "Choose a folder in the left sidebar. Search by file or subfolder name, or drop a file into the window. Ctrl + B toggles the sidebar. All processing takes place on your device.",
  "Наведи курсор на миниатюру, чтобы рассмотреть постройку крупнее. Кнопка с картинкой рядом с заголовком «Схемы» переключает список между миниатюрами и компактными строками.": "Hover over a thumbnail for a larger preview. The picture button next to Schematics switches between previews and a compact list.",
  "Слои показывают высоту Y от нижнего края схемы. На одиночном слое сетка обводит границы блоков. Чтобы сохранить только видимые слои, выбери «Правка» → «Обрезка» → «Взять слои» и примени обрезку.": "Layer numbers start at the bottom of the schematic. In Single mode the grid outlines each block. To keep just the visible layers, choose Edit → Crop → Use layers and apply the crop.",
  "Нажми F2 или Ctrl + S, задай имя и выбери формат копии. Можно конвертировать .litematic в .schem и обратно. Расширение добавится автоматически. Флажок позволяет изменить и название в данных схемы. Исходный файл остаётся на месте.": "Press F2 or Ctrl + S to name a copy and choose its format. You can convert between .litematic and .schem. The extension is added automatically. The checkbox also updates the name inside the schematic. The original file stays intact.",
  "Значок глаза в списке материалов скрывает блоки только на экране. Барьеры, блоки света и пустоты изначально скрыты. В CSV попадают видимые материалы.": "Click the eye next to a material to hide it in the viewer. Barriers, light blocks and structure voids start hidden. CSV exports include visible materials.",
  "Выбери материал в списке для массовой замены. Для модов можно указать полный ID. Убедись, что новый блок и его свойства есть в целевой версии игры. Соседние блоки, освещение и механизмы автоматически не пересчитываются.": "Click a material to replace blocks in bulk. For modded blocks, enter the full ID. Check that your target game version supports the new block and its properties. Kubometr does not recalculate connections, lighting or redstone behavior.",
  "Внизу окна можно выбрать ресурс-пак ZIP или клиент JAR. Кнопка «Сбросить» вернёт исходный набор. Отдельные модели и крупные схемы отображаются упрощённо. Сущности в 3D не показываются.": "Click the texture label at the bottom to load a resource pack ZIP or a client JAR. Reset restores the default pack. Some models and large builds use simplified geometry. Entities are not rendered.",
  "Свободная программа под лицензией AGPL-3.0-only, без гарантий. Исходный код и условия лицензии доступны в репозитории проекта.": "Free software under AGPL-3.0-only, supplied without warranty. The project repository contains the source code and license terms.",
  "Неофициальная программа для Minecraft Java Edition. Не связана с Mojang или Microsoft и не одобрена ими.": "Unofficial tool for Minecraft Java Edition. Not approved by or associated with Mojang or Microsoft."
};

// Capture only the original template. Paths, block IDs and user-entered
// names must never be translated even if they happen to match a label.
export function bindInterface(){
  const bindings=[];
  const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
  while(walker.nextNode()){
    const node=walker.currentNode;
    if(node.parentElement.tagName==='SCRIPT')continue;
    const ru=node.data,key=ru.trim();
    if(Object.hasOwn(labels,key))bindings.push(()=>node.data=tr(ru,ru.replace(key,labels[key])))
  }
  for(const el of document.querySelectorAll('[title],[placeholder],[aria-label]')){
    for(const attr of ['title','aria-label','placeholder']){
      const ru=el.getAttribute(attr);
      if(Object.hasOwn(labels,ru))bindings.push(()=>el.setAttribute(attr,tr(ru,labels[ru])))
    }
  }
  return ()=>{
    document.documentElement.lang=locale;
    for(const apply of bindings)apply();
    for(const flag of document.querySelectorAll('[data-lang]'))flag.setAttribute('aria-pressed',String(flag.dataset.lang===locale))
  }
}
