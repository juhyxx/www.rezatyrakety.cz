const DEFAULT_FILE_STYLE = 'bg-white text-slate-700 border-slate-950 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-600';

const ICON_CLASSES = {
    mp3: { icon: 'fa-volume-up', cls: 'bg-brand/10 text-brand border-brand/30' },
    md: { icon: 'fa-file-text-o', cls: 'bg-slate-900 text-white border-slate-800' },
    markdown: { icon: 'fa-file-text-o', cls: 'bg-slate-900 text-white border-slate-800' },
    pdf: { icon: 'fa-file-pdf-o', cls: 'bg-red-900 text-white border-red-900' },
    html: { icon: 'fa-file-text-o', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
    htm: { icon: 'fa-file-text-o', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
};

const TABS_STYLE = { icon: 'fa-music', cls: 'bg-brand text-white border-slate-950 dark:border-amber-400' };
['gp', 'gpx', 'gp5', 'gp4', 'gp3'].forEach((ext) => {
    ICON_CLASSES[ext] = TABS_STYLE;
});

export function createFileList(song, files = []) {
    const fragment = document.createDocumentFragment();
    (files || []).forEach((file, index) => {
        fragment.appendChild(createFileItem(song, file, index));
    });
    return fragment;
}

function createFileItem(song, file, index) {
    const ext = (file.extension || '').toLowerCase();
    const meta = ICON_CLASSES[ext] || { icon: 'fa-file-o', cls: DEFAULT_FILE_STYLE };
    const li = document.createElement('li');
    li.className = `flex flex-col items-center justify-center gap-2 w-20 h-20 text-center border-2 shadow-sm dark:shadow-none text-[0.6rem] font-semibold tracking-[0.08em] uppercase ${meta.cls} mb-2`;

    const link = document.createElement('a');
    link.href = resolveFileHref(song, file);
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.className = 'flex flex-col items-center justify-center gap-2 h-full w-full';
    link.dataset.fileIndex = String(index);
    if (file.type === 'lyrics') {
        link.dataset.lyrics = 'true';
    }
    if (file.type === 'tabs') {
        link.dataset.tabs = 'true';
    }

    const icon = document.createElement('i');
    icon.className = `fa ${meta.icon} text-xl`;
    const label = document.createElement('span');
    label.textContent = file.type === 'tabs' ? 'Player' : file.filename;

    link.append(icon, label);

    li.appendChild(link);
    return li;
}

function resolveFileHref(song, file) {
    return file.url;
}
