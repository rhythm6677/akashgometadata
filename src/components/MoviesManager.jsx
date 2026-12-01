import React, { useState, useRef, useEffect } from 'react';
import {
  Download, Plus, Trash2, Upload, Save, Grid, Edit2, Check, X, Archive,
  Image as ImageIcon, FileSpreadsheet, Film, ChevronDown
} from 'lucide-react';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import {
  normalizeText,
  formatDate,
  getImageDimensions,
  parseCSV,
  exportRowsToCSV,
  exportRowsToXLS
} from '../utils/contentHelpers';

const MOVIE_HEADERS = [
  'contentId', 'provider', 'contentType', 'keywords', 'rating', 'duration(sec)',
  'yearOfRelease', 'landscape', 'portrait', 'languages', 'summary', 'title',
  'filename', 'actor', 'director', 'genres', 'audioLanguages', 'isHd',
  'expiryDate', 'is_free', 'subtitles'
];

const MOVIE_DATA_KEYS = [
  'contentId', 'provider', 'contentType', 'keywords', 'rating', 'duration',
  'yearOfRelease', 'landscape', 'portrait', 'languages', 'summary', 'title',
  'filename', 'actor', 'director', 'genres', 'audioLanguages', 'isHd',
  'expiryDate', 'is_free', 'subtitles'
];

const LANGUAGE_OPTIONS = ['Hindi', 'Bengali', 'English'];

const GENRE_OPTIONS = [
  'Action', 'Biography', 'Comedy', 'Cricket', 'Crime', 'Documentary', 'Drama',
  'Education', 'Family', 'Fantasy', 'Fiction', 'Food', 'Historical', 'History',
  'Infotainment', 'Inspiration', 'Investigation', 'Kids', 'Kids & Family',
  'Murder', 'Musical', 'Mystery', 'Non Fiction', 'Romance', 'Sad', 'Sci-Fi',
  'Short Film', 'Social', 'Sports', 'Suspense', 'Thriller', 'War'
];

const INITIAL_COLUMN_WIDTHS = {
  actions: 80, contentId: 180, provider: 120, contentType: 120, keywords: 220,
  rating: 90, duration: 120, yearOfRelease: 110, landscape: 230, portrait: 230,
  languages: 120, summary: 320, title: 200, filename: 200, actor: 220,
  director: 180, genres: 160, audioLanguages: 140, isHd: 80, expiryDate: 120,
  is_free: 90, subtitles: 120
};

const MoviesManager = ({ isActive = true }) => {
  const [movieTitles, setMovieTitles] = useState('');

  const [provider, setProvider] = useState('AkashGo');
  const [contentType, setContentType] = useState('Movies');
  const [keywords, setKeywords] = useState('');
  const [rating, setRating] = useState('U/A');
  const [durationSeconds, setDurationSeconds] = useState('');
  const [yearOfRelease, setYearOfRelease] = useState('2026');
  const [languages, setLanguages] = useState('Bengali');
  const [summary, setSummary] = useState('');
  const [actor, setActor] = useState('');
  const [director, setDirector] = useState('');
  const [selectedGenres, setSelectedGenres] = useState(['Action', 'Drama']);
  const [showGenresMenu, setShowGenresMenu] = useState(false);
  const [genreSearch, setGenreSearch] = useState('');
  const [audioLanguages, setAudioLanguages] = useState('Bengali');
  const [isHd, setIsHd] = useState('HD');
  const [expiryDate, setExpiryDate] = useState('2099-12-31');
  const [isFree, setIsFree] = useState('FALSE');
  const [subtitles, setSubtitles] = useState('');
  const genresDropdownRef = useRef(null);

  const [movieData, setMovieData] = useState([]);
  const [savedSheets, setSavedSheets] = useState([]);
  const [currentSheetName, setCurrentSheetName] = useState('');
  const [isEditingName, setIsEditingName] = useState(false);
  const [editedSheetName, setEditedSheetName] = useState('');
  const [showSheetMenu, setShowSheetMenu] = useState(false);
  const [viewMode, setViewMode] = useState('form');
  const [editingCell, setEditingCell] = useState({ index: null, field: null, value: '' });
  const [columnWidths, setColumnWidths] = useState(INITIAL_COLUMN_WIDTHS);
  const [resizing, setResizing] = useState(null);

  const tableRef = useRef(null);
  const topScrollRef = useRef(null);
  const bottomScrollRef = useRef(null);
  const [tableScrollWidth, setTableScrollWidth] = useState(0);
  const isSyncingScroll = useRef(false);
  const [uploadedImages, setUploadedImages] = useState([]);

  useEffect(() => {
    try {
      const sheets = localStorage.getItem('savedMovieSheets');
      if (sheets) {
        setSavedSheets(JSON.parse(sheets));
      }
    } catch (error) {
      console.error('Error loading saved movie sheets:', error);
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('savedMovieSheets', JSON.stringify(savedSheets));
    } catch (error) {
      console.error('Error saving movie sheets:', error);
    }
  }, [savedSheets]);

  useEffect(() => {
    const handleMouseMove = (e) => {
      if (!resizing) return;
      const newWidth = Math.max(50, resizing.startWidth + (e.clientX - resizing.startX));
      setColumnWidths((prev) => ({ ...prev, [resizing.column]: newWidth }));
    };
    const handleMouseUp = () => setResizing(null);
    if (resizing) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      return () => {
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
      };
    }
  }, [resizing]);

  useEffect(() => {
    if (isActive && tableRef.current) {
      setTableScrollWidth(tableRef.current.scrollWidth);
    }
  }, [movieData, columnWidths, isActive]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (genresDropdownRef.current && !genresDropdownRef.current.contains(e.target)) {
        setShowGenresMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const genresString = selectedGenres.join(', ');

  const toggleGenre = (genre) => {
    setSelectedGenres((prev) =>
      prev.includes(genre) ? prev.filter((g) => g !== genre) : [...prev, genre]
    );
  };

  const parsedMovieTitles = movieTitles
    .split(/[\n,]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const buildMovieRow = (movieTitle) => {
    const cleanTitle = movieTitle.trim();
    const resolvedId = normalizeText(cleanTitle);
    return {
      contentId: resolvedId,
      provider,
      contentType,
      keywords,
      rating,
      duration: durationSeconds,
      yearOfRelease,
      landscape: `${resolvedId}_Landscape.jpg`,
      portrait: `${resolvedId}_Portrait.jpg`,
      languages,
      summary,
      title: cleanTitle,
      filename: `${resolvedId}.mp4`,
      actor,
      director,
      genres: genresString,
      audioLanguages,
      isHd,
      expiryDate: expiryDate ? formatDate(expiryDate) : '',
      is_free: isFree,
      subtitles
    };
  };

  const scrollToTable = () => {
    setTimeout(() => {
      const tableElement = document.getElementById('movies-table-section');
      if (tableElement) {
        tableElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 100);
  };

  const handleGenerateMovies = () => {
    if (parsedMovieTitles.length === 0) return alert('Please enter at least one movie title');

    const newRows = parsedMovieTitles.map((t) => buildMovieRow(t));
    setMovieData((prev) => [...prev, ...newRows]);
    scrollToTable();
  };

  const handleImportCSV = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseCSV(text);
      if (parsed.length < 2) {
        alert('CSV file has no data rows');
        return;
      }

      const fileHeaders = parsed[0].map((h) => h.trim().toLowerCase());
      const findCol = (names) => fileHeaders.findIndex((h) => names.includes(h));

      const colIndex = {
        contentId: findCol(['contentid']),
        provider: findCol(['provider']),
        contentType: findCol(['contenttype']),
        keywords: findCol(['keywords']),
        rating: findCol(['rating']),
        duration: findCol(['duration(sec)', 'duration']),
        yearOfRelease: findCol(['yearofrelease']),
        landscape: findCol(['landscape']),
        portrait: findCol(['portrait']),
        languages: findCol(['languages']),
        summary: findCol(['summary']),
        title: findCol(['title']),
        filename: findCol(['filename']),
        actor: findCol(['actor']),
        director: findCol(['director']),
        genres: findCol(['genres']),
        audioLanguages: findCol(['audiolanguages']),
        isHd: findCol(['ishd']),
        expiryDate: findCol(['expirydate']),
        is_free: findCol(['is_free', 'isfree']),
        subtitles: findCol(['subtitles'])
      };

      const importedRows = parsed.slice(1).map((r) => {
        const getVal = (key) => (colIndex[key] >= 0 ? (r[colIndex[key]] ?? '') : '');
        const rowTitle = getVal('title') || getVal('contentId');
        const rowId = getVal('contentId') || normalizeText(rowTitle);
        return {
          contentId: rowId,
          provider: getVal('provider') || provider,
          contentType: getVal('contentType') || contentType,
          keywords: getVal('keywords'),
          rating: getVal('rating'),
          duration: getVal('duration'),
          yearOfRelease: getVal('yearOfRelease'),
          landscape: getVal('landscape') || `${rowId}_Landscape.jpg`,
          portrait: getVal('portrait') || `${rowId}_Portrait.jpg`,
          languages: getVal('languages'),
          summary: getVal('summary'),
          title: rowTitle,
          filename: getVal('filename') || `${rowId}.mp4`,
          actor: getVal('actor'),
          director: getVal('director'),
          genres: getVal('genres'),
          audioLanguages: getVal('audioLanguages'),
          isHd: getVal('isHd'),
          expiryDate: getVal('expiryDate'),
          is_free: getVal('is_free') || 'FALSE',
          subtitles: getVal('subtitles')
        };
      });

      setMovieData((prev) => [...prev, ...importedRows]);
      scrollToTable();
    } catch (err) {
      console.error('Error importing CSV:', err);
      alert('Failed to parse CSV file');
    } finally {
      e.target.value = '';
    }
  };

  // Saved Sheets management
  const saveCurrentSheet = () => {
    if (movieData.length === 0) return alert('No movie data to save');
    const sheetName = currentSheetName || `Movies_${Date.now()}`;

    const sheet = {
      name: sheetName,
      data: movieData,
      timestamp: Date.now()
    };

    const existingIndex = savedSheets.findIndex((s) => s.name === sheetName);
    let updatedSheets;
    if (existingIndex >= 0) {
      updatedSheets = [...savedSheets];
      updatedSheets[existingIndex] = sheet;
      alert('✅ Movie sheet updated successfully!');
    } else {
      updatedSheets = [...savedSheets, sheet];
      alert('✅ Movie sheet saved successfully!');
    }

    setSavedSheets(updatedSheets);
    setCurrentSheetName(sheetName);
  };

  const loadSheet = (sheetName) => {
    const sheet = savedSheets.find((s) => s.name === sheetName);
    if (sheet) {
      setMovieData(sheet.data);
      setCurrentSheetName(sheetName);
      setShowSheetMenu(false);
      setViewMode('form');
    }
  };

  const deleteSheet = (sheetName, e) => {
    e.stopPropagation();
    if (!window.confirm(`Delete "${sheetName}"?`)) return;
    setSavedSheets((prev) => prev.filter((s) => s.name !== sheetName));
    if (currentSheetName === sheetName) {
      setMovieData([]);
      setCurrentSheetName('');
    }
  };

  const createNewSheet = () => {
    setMovieData([]);
    setCurrentSheetName('');
    setShowSheetMenu(false);
    setViewMode('form');
  };

  const startEditingSheetName = () => {
    if (!currentSheetName) return alert('Please save the sheet first');
    setEditedSheetName(currentSheetName);
    setIsEditingName(true);
  };

  const saveSheetName = () => {
    if (!editedSheetName.trim()) return alert('Sheet name cannot be empty');
    if (savedSheets.some((s) => s.name === editedSheetName && s.name !== currentSheetName)) {
      return alert('A sheet with this name already exists');
    }
    setSavedSheets((prev) =>
      prev.map((s) => (s.name === currentSheetName ? { ...s, name: editedSheetName } : s))
    );
    setCurrentSheetName(editedSheetName);
    setIsEditingName(false);
  };

  const cancelEditingName = () => {
    setIsEditingName(false);
    setEditedSheetName('');
  };

  // Inline table cell editing
  const startCellEdit = (index, field, value) => {
    setEditingCell({ index, field, value: value || '' });
  };

  const saveCellEdit = () => {
    if (editingCell.index !== null && editingCell.field) {
      const updated = [...movieData];
      updated[editingCell.index][editingCell.field] = editingCell.value;
      setMovieData(updated);
      setEditingCell({ index: null, field: null, value: '' });
    }
  };

  const cancelCellEdit = () => setEditingCell({ index: null, field: null, value: '' });

  const handleDeleteRow = (index) => {
    setMovieData((prev) => prev.filter((_, i) => i !== index));
  };

  const handleMouseDown = (e, column) => {
    setResizing({ column, startX: e.clientX, startWidth: columnWidths[column] });
  };

  const handleTopScroll = (e) => {
    if (isSyncingScroll.current) {
      isSyncingScroll.current = false;
      return;
    }
    if (bottomScrollRef.current) {
      isSyncingScroll.current = true;
      bottomScrollRef.current.scrollLeft = e.target.scrollLeft;
    }
  };

  const handleBottomScroll = (e) => {
    if (isSyncingScroll.current) {
      isSyncingScroll.current = false;
      return;
    }
    if (topScrollRef.current) {
      isSyncingScroll.current = true;
      topScrollRef.current.scrollLeft = e.target.scrollLeft;
    }
  };

  // Image matching & renaming for Movies
  const findMatchingMovieId = (imageNamePrefix) => {
    const normalizedImage = normalizeText(imageNamePrefix).toLowerCase();
    let bestContentId = null;
    let bestLength = 0;

    movieData.forEach((row) => {
      const candidates = [
        normalizeText(row.title || '').toLowerCase(),
        normalizeText(row.contentId || '').toLowerCase()
      ].filter(Boolean);

      candidates.forEach((key) => {
        if ((normalizedImage.startsWith(key) || normalizedImage.includes(key)) && key.length > bestLength) {
          bestContentId = row.contentId;
          bestLength = key.length;
        }
      });
    });

    return bestContentId;
  };

  const computeMovieImageName = (matchedContentId, orientation) => {
    if (!matchedContentId) return '';
    const row = movieData.find((r) => r.contentId === matchedContentId);
    if (!row) return '';
    return orientation === 'Landscape' ? row.landscape : row.portrait;
  };

  const handleImageUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const newEntries = [];
    for (const file of files) {
      const noExt = file.name.replace(/\.[^/.]+$/, '');
      const resMatch = noExt.match(/^(.*?)(\d{2,5})\s*[x*]\s*(\d{2,5})/i);
      let prefix = noExt;
      let width = null;
      let height = null;

      if (resMatch) {
        prefix = resMatch[1];
        width = parseInt(resMatch[2], 10);
        height = parseInt(resMatch[3], 10);
      }

      if (!width || !height) {
        const dims = await getImageDimensions(file);
        width = dims.width;
        height = dims.height;
      }

      const orientation = width && height && width < height ? 'Portrait' : 'Landscape';
      const matchedContentId = findMatchingMovieId(prefix);

      newEntries.push({
        id: Date.now() + '_' + Math.random().toString(36).slice(2),
        file,
        originalName: file.name,
        previewUrl: URL.createObjectURL(file),
        width,
        height,
        orientation,
        matchedContentId
      });
    }

    setUploadedImages((prev) => [...prev, ...newEntries]);
    e.target.value = '';
  };

  const updateImageOverride = (id, field, value) => {
    setUploadedImages((prev) =>
      prev.map((img) => (img.id === id ? { ...img, [field]: value } : img))
    );
  };

  const removeImage = (id) => {
    setUploadedImages((prev) => {
      const target = prev.find((img) => img.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((img) => img.id !== id);
    });
  };

  const clearAllImages = () => {
    uploadedImages.forEach((img) => URL.revokeObjectURL(img.previewUrl));
    setUploadedImages([]);
  };

  const downloadImage = (img) => {
    const fileName = computeMovieImageName(img.matchedContentId, img.orientation);
    if (!fileName) return alert('No matching movie row for this image yet. Please select one manually.');
    const url = URL.createObjectURL(img.file);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadAllAsZip = async () => {
    const readyImages = uploadedImages
      .map((img) => ({ img, fileName: computeMovieImageName(img.matchedContentId, img.orientation) }))
      .filter((entry) => entry.fileName);

    if (readyImages.length === 0) return alert('No matched images to download yet.');
    const zip = new JSZip();
    readyImages.forEach((entry) => zip.file(entry.fileName, entry.img.file));
    const blob = await zip.generateAsync({ type: 'blob' });
    saveAs(blob, `movie_images_${Date.now()}.zip`);
  };

  const renderResizer = (column) => (
    <div
      className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-blue-500 z-10"
      onMouseDown={(e) => handleMouseDown(e, column)}
    />
  );

  const TableHeader = ({ column, label }) => (
    <th
      className="border border-gray-300 px-2 py-2 text-left font-semibold relative"
      style={{ width: `${columnWidths[column]}px` }}
    >
      {label}
      {renderResizer(column)}
    </th>
  );

  const TableCell = ({ index, field, value }) => {
    const isEditing = editingCell.index === index && editingCell.field === field;
    if (isEditing) {
      return (
        <td className="border border-gray-300 px-2 py-1" style={{ width: `${columnWidths[field]}px` }}>
          <input
            type="text"
            value={editingCell.value}
            onChange={(e) => setEditingCell({ ...editingCell, value: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Enter') saveCellEdit();
              else if (e.key === 'Escape') cancelCellEdit();
            }}
            onBlur={saveCellEdit}
            autoFocus
            className="w-full px-1 py-1 border border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder={field === 'duration' ? 'Seconds' : ''}
          />
        </td>
      );
    }

    return (
      <td
        className="border border-gray-300 px-2 py-1 cursor-pointer hover:bg-gray-100"
        style={{ width: `${columnWidths[field]}px`, maxWidth: `${columnWidths[field]}px`, height: '36px' }}
        onClick={() => startCellEdit(index, field, value)}
        title={value || ''}
      >
        <div className="px-1 py-1 truncate whitespace-nowrap overflow-hidden">{value || ''}</div>
      </td>
    );
  };

  if (viewMode === 'grid') {
    return (
      <div>
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-2xl font-bold text-gray-800">All Saved Movie Sheets</h2>
          <button
            onClick={() => setViewMode('form')}
            className="bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700 transition"
          >
            Back to Form
          </button>
        </div>

        {savedSheets.length === 0 ? (
          <div className="bg-white rounded-lg shadow-md p-12 text-center">
            <p className="text-gray-500 text-lg">No saved movie sheets yet</p>
            <button
              onClick={() => setViewMode('form')}
              className="mt-4 bg-blue-600 text-white py-2 px-6 rounded-md hover:bg-blue-700 transition"
            >
              Create Your First Movie Sheet
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {savedSheets.map((sheet) => (
              <div
                key={sheet.name}
                onClick={() => loadSheet(sheet.name)}
                className="bg-white rounded-lg shadow-md hover:shadow-lg transition-shadow cursor-pointer"
              >
                <div className="p-6">
                  <div className="flex justify-between items-start mb-4">
                    <h3 className="text-xl font-bold text-gray-800 break-words flex-1">{sheet.name}</h3>
                    <button
                      onClick={(e) => deleteSheet(sheet.name, e)}
                      className="text-red-600 hover:text-red-800 ml-2"
                      title="Delete"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-gray-600">Movies:</span>
                      <span className="font-semibold text-gray-800">{sheet.data.length}</span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-gray-600">Last Modified:</span>
                      <span className="font-semibold text-gray-800">
                        {new Date(sheet.timestamp).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                  <div className="mt-4 pt-4 border-t border-gray-200">
                    <button className="w-full bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700 transition">
                      Open Sheet
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      {/* Toolbar */}
      <div className="flex justify-between items-center mb-4 flex-wrap gap-2">
        <div className="flex items-center gap-2 text-gray-700">
          <Film size={22} className="text-blue-600" />
          <span className="text-lg font-semibold">Movies Metadata Builder</span>
        </div>

        <div className="flex gap-2 flex-wrap">
          <label className="bg-amber-600 text-white py-2 px-4 rounded-md hover:bg-amber-700 transition flex items-center gap-2 cursor-pointer">
            <FileSpreadsheet size={18} />Import CSV
            <input type="file" accept=".csv,text/csv" onChange={handleImportCSV} className="hidden" />
          </label>
          <button
            onClick={createNewSheet}
            className="bg-purple-600 text-white py-2 px-4 rounded-md hover:bg-purple-700 transition flex items-center gap-2"
          >
            <Plus size={18} />New Sheet
          </button>
          <button
            onClick={() => setViewMode('grid')}
            className="bg-indigo-600 text-white py-2 px-4 rounded-md hover:bg-indigo-700 transition flex items-center gap-2"
          >
            <Grid size={18} />View All Sheets
          </button>
          <div className="relative">
            <button
              onClick={() => setShowSheetMenu(!showSheetMenu)}
              className="bg-gray-600 text-white py-2 px-4 rounded-md hover:bg-gray-700 transition"
            >
              Saved Sheets ({savedSheets.length})
            </button>
            {showSheetMenu && (
              <div className="absolute right-0 mt-2 w-64 bg-white rounded-lg shadow-lg border border-gray-200 z-50">
                <div className="p-2">
                  <button
                    onClick={createNewSheet}
                    className="w-full text-left px-3 py-2 hover:bg-blue-50 rounded flex items-center gap-2 text-blue-600 font-medium"
                  >
                    <Plus size={16} />Create New Sheet
                  </button>
                  {savedSheets.length > 0 && (
                    <div className="border-t border-gray-200 mt-2 pt-2">
                      <div className="text-xs text-gray-500 px-3 py-1 font-medium">SAVED MOVIE SHEETS</div>
                      {savedSheets.map((sheet) => (
                        <div key={sheet.name} className="flex items-center gap-2 px-3 py-2 hover:bg-gray-50 rounded group">
                          <button onClick={() => loadSheet(sheet.name)} className="flex-1 text-left text-sm">
                            <div className="font-medium text-gray-800">{sheet.name}</div>
                            <div className="text-xs text-gray-500">{sheet.data.length} movies</div>
                          </button>
                          <button
                            onClick={(e) => deleteSheet(sheet.name, e)}
                            className="opacity-0 group-hover:opacity-100 text-red-600 hover:text-red-800"
                            title="Delete"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {currentSheetName && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg px-4 py-2 mb-4 flex items-center justify-between">
          {isEditingName ? (
            <div className="flex items-center gap-2 flex-1">
              <input
                type="text"
                value={editedSheetName}
                onChange={(e) => setEditedSheetName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') saveSheetName();
                  if (e.key === 'Escape') cancelEditingName();
                }}
                className="flex-1 px-3 py-1 border border-blue-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                autoFocus
              />
              <button onClick={saveSheetName} className="text-green-600 hover:text-green-800" title="Save">
                <Check size={20} />
              </button>
              <button onClick={cancelEditingName} className="text-red-600 hover:text-red-800" title="Cancel">
                <X size={20} />
              </button>
            </div>
          ) : (
            <>
              <span className="text-sm text-blue-800">
                Current Movie Sheet: <strong>{currentSheetName}</strong>
              </span>
              <button
                onClick={startEditingSheetName}
                className="text-blue-600 hover:text-blue-800 flex items-center gap-1"
                title="Edit"
              >
                <Edit2 size={16} />
                <span className="text-sm">Edit Name</span>
              </button>
            </>
          )}
        </div>
      )}

      {/* Movie Form Card */}
      <div className="bg-white rounded-lg shadow-md p-6 mb-6">
        <h2 className="text-xl font-semibold text-gray-700 mb-4">Add New Bulk Movies</h2>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="col-span-full">
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Movie Titles (comma or new-line separated)
            </label>
            <textarea
              value={movieTitles}
              onChange={(e) => setMovieTitles(e.target.value)}
              rows="3"
              placeholder="Amazon Obhijaan, Power, ..."
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            {parsedMovieTitles.length > 0 ? (
              <p className="text-xs text-gray-500 mt-1 truncate">
                Auto-generated IDs ({parsedMovieTitles.length}):{' '}
                {parsedMovieTitles
                  .slice(0, 3)
                  .map((t) => {
                    const id = normalizeText(t);
                    return `${id} (${id}.mp4, ${id}_Landscape.jpg, ${id}_Portrait.jpg)`;
                  })
                  .join(' | ')}
                {parsedMovieTitles.length > 3 ? ` +${parsedMovieTitles.length - 3} more` : ''}
              </p>
            ) : (
              <p className="text-xs text-gray-500 mt-1">
                Enter 1 title for a single movie or multiple titles for bulk. contentId, Landscape, Portrait &amp; filename auto-generate from each title.
              </p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Provider</label>
            <input
              type="text"
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Content Type</label>
            <input
              type="text"
              value={contentType}
              onChange={(e) => setContentType(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Keywords</label>
            <input
              type="text"
              value={keywords}
              onChange={(e) => setKeywords(e.target.value)}
              placeholder="e.g. AmazonObhijaan, Dev, SVF, BengaliMovie"
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Rating</label>
            <input
              type="text"
              value={rating}
              onChange={(e) => setRating(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Duration (seconds)</label>
            <input
              type="number"
              value={durationSeconds}
              onChange={(e) => setDurationSeconds(e.target.value)}
              placeholder="e.g. 8337"
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Year of Release</label>
            <input
              type="text"
              value={yearOfRelease}
              onChange={(e) => setYearOfRelease(e.target.value)}
              placeholder="e.g. 2017"
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Languages</label>
            <select
              value={languages}
              onChange={(e) => setLanguages(e.target.value)}
              aria-label="Languages"
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
            >
              {LANGUAGE_OPTIONS.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Actor</label>
            <input
              type="text"
              value={actor}
              onChange={(e) => setActor(e.target.value)}
              placeholder="e.g. Dev, David James, Svetlana Gulakova"
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Director</label>
            <input
              type="text"
              value={director}
              onChange={(e) => setDirector(e.target.value)}
              placeholder="e.g. Kamaleswar Mukherjee"
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="relative" ref={genresDropdownRef}>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Genres (Multi-select)
            </label>
            <button
              type="button"
              onClick={() => setShowGenresMenu((prev) => !prev)}
              aria-label="Select Genres"
              className="w-full px-3 py-2 border border-gray-300 rounded-md bg-white text-left flex items-center justify-between gap-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <span className={`truncate text-sm ${selectedGenres.length ? 'text-gray-800' : 'text-gray-400'}`}>
                {genresString || 'Select genres...'}
              </span>
              <span className="flex items-center gap-1 flex-shrink-0">
                {selectedGenres.length > 0 && (
                  <span className="text-xs bg-blue-100 text-blue-700 font-semibold px-1.5 py-0.5 rounded">
                    {selectedGenres.length}
                  </span>
                )}
                <ChevronDown size={16} className="text-gray-500" />
              </span>
            </button>

            {showGenresMenu && (
              <div className="absolute left-0 right-0 mt-1 bg-white border border-gray-200 rounded-lg shadow-lg z-40 p-3">
                <div className="flex items-center gap-2 mb-2">
                  <input
                    type="text"
                    value={genreSearch}
                    onChange={(e) => setGenreSearch(e.target.value)}
                    placeholder="Filter genres..."
                    className="flex-1 px-2 py-1 text-sm border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  {selectedGenres.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedGenres([])}
                      className="text-xs text-red-600 hover:text-red-800 font-medium px-2 py-1"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <div className="max-h-56 overflow-y-auto grid grid-cols-2 gap-1">
                  {GENRE_OPTIONS.filter((g) =>
                    g.toLowerCase().includes(genreSearch.trim().toLowerCase())
                  ).map((genre) => {
                    const checked = selectedGenres.includes(genre);
                    return (
                      <label
                        key={genre}
                        className={`flex items-center gap-2 px-2 py-1 rounded text-sm cursor-pointer ${
                          checked ? 'bg-blue-50 text-blue-700 font-medium' : 'hover:bg-gray-50 text-gray-700'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleGenre(genre)}
                          className="rounded text-blue-600 focus:ring-blue-500"
                        />
                        <span className="truncate">{genre}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {selectedGenres.length > 0 && (
              <div className="flex flex-wrap gap-1 mt-1.5">
                {selectedGenres.map((genre) => (
                  <span
                    key={genre}
                    className="inline-flex items-center gap-1 text-xs bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-full"
                  >
                    {genre}
                    <button
                      type="button"
                      onClick={() => toggleGenre(genre)}
                      className="hover:text-blue-900"
                      aria-label={`Remove ${genre}`}
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Audio Languages</label>
            <select
              value={audioLanguages}
              onChange={(e) => setAudioLanguages(e.target.value)}
              aria-label="Audio Languages"
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
            >
              {LANGUAGE_OPTIONS.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Is HD</label>
            <input
              type="text"
              value={isHd}
              onChange={(e) => setIsHd(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Expiry Date</label>
            <input
              type="date"
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Is Free (is_free)</label>
            <select
              value={isFree}
              onChange={(e) => setIsFree(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
            >
              <option value="FALSE">FALSE</option>
              <option value="TRUE">TRUE</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Subtitles</label>
            <input
              type="text"
              value={subtitles}
              onChange={(e) => setSubtitles(e.target.value)}
              placeholder="Optional (leave blank if none)"
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="col-span-full">
            <label className="block text-sm font-medium text-gray-700 mb-1">Summary</label>
            <textarea
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              rows="2"
              placeholder="Movie synopsis / description..."
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        <button
          onClick={handleGenerateMovies}
          className="mt-6 w-full bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700 transition flex items-center justify-center gap-2"
        >
          <Upload size={20} />Generate Bulk Movies
        </button>
      </div>

      {/* Movies Data Table */}
      {movieData.length > 0 && (
        <div id="movies-table-section" className="bg-white rounded-lg shadow-md p-6">
          <div className="flex justify-between items-center mb-4 flex-wrap gap-2">
            <h2 className="text-xl font-semibold text-gray-700">
              Movie Content Data ({movieData.length} items)
            </h2>
            <div className="flex gap-2 flex-wrap">
              <button
                onClick={saveCurrentSheet}
                className="bg-green-600 text-white py-2 px-4 rounded-md hover:bg-green-700 transition flex items-center gap-2"
              >
                <Save size={18} />Save Sheet
              </button>
              <button
                onClick={() => exportRowsToCSV(movieData, MOVIE_HEADERS, MOVIE_DATA_KEYS, 'movies_insert_')}
                className="bg-green-600 text-white py-2 px-4 rounded-md hover:bg-green-700 transition flex items-center gap-2"
              >
                <Download size={18} />Export CSV
              </button>
              <button
                onClick={() => exportRowsToXLS(movieData, MOVIE_HEADERS, MOVIE_DATA_KEYS, 'movies_insert_')}
                className="bg-green-600 text-white py-2 px-4 rounded-md hover:bg-green-700 transition flex items-center gap-2"
              >
                <Download size={18} />Export XLSX
              </button>
            </div>
          </div>

          <div className="text-sm text-gray-600 mb-2">
            💡 Click any cell to edit. Press Enter to save, Escape to cancel. Drag borders to resize columns.
          </div>

          <div ref={topScrollRef} onScroll={handleTopScroll} className="overflow-x-auto overflow-y-hidden" style={{ height: '16px' }}>
            <div style={{ width: `${tableScrollWidth}px`, height: '1px' }} />
          </div>

          <div ref={bottomScrollRef} onScroll={handleBottomScroll} className="overflow-x-auto">
            <table
              className="border-collapse text-sm"
              ref={tableRef}
              style={{ width: 'max-content', tableLayout: 'fixed' }}
            >
              <thead>
                <tr className="bg-gray-100">
                  <th
                    className="border border-gray-300 px-2 py-2 text-left font-semibold relative"
                    style={{ width: `${columnWidths.actions}px` }}
                  >
                    Actions{renderResizer('actions')}
                  </th>
                  <TableHeader column="contentId" label="contentId" />
                  <TableHeader column="provider" label="provider" />
                  <TableHeader column="contentType" label="contentType" />
                  <TableHeader column="keywords" label="keywords" />
                  <TableHeader column="rating" label="rating" />
                  <TableHeader column="duration" label="duration(sec)" />
                  <TableHeader column="yearOfRelease" label="yearOfRelease" />
                  <TableHeader column="landscape" label="landscape" />
                  <TableHeader column="portrait" label="portrait" />
                  <TableHeader column="languages" label="languages" />
                  <TableHeader column="summary" label="summary" />
                  <TableHeader column="title" label="title" />
                  <TableHeader column="filename" label="filename" />
                  <TableHeader column="actor" label="actor" />
                  <TableHeader column="director" label="director" />
                  <TableHeader column="genres" label="genres" />
                  <TableHeader column="audioLanguages" label="audioLanguages" />
                  <TableHeader column="isHd" label="isHd" />
                  <TableHeader column="expiryDate" label="expiryDate" />
                  <TableHeader column="is_free" label="is_free" />
                  <TableHeader column="subtitles" label="subtitles" />
                </tr>
              </thead>
              <tbody>
                {movieData.map((row, index) => (
                  <tr key={index} className="hover:bg-gray-50">
                    <td className="border border-gray-300 px-2 py-1" style={{ width: `${columnWidths.actions}px` }}>
                      <button
                        onClick={() => handleDeleteRow(index)}
                        className="text-red-600 hover:text-red-800"
                        title="Delete"
                      >
                        <Trash2 size={16} />
                      </button>
                    </td>
                    {MOVIE_DATA_KEYS.map((key) => (
                      <TableCell key={key} index={index} field={key} value={row[key]} />
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <button
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="mt-6 w-full bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700 transition flex items-center justify-center gap-2"
          >
            <Plus size={20} />Add More Movies (Scroll to Top)
          </button>
        </div>
      )}

      {/* Rename & Download Movie Images */}
      {movieData.length > 0 && (
        <div className="bg-white rounded-lg shadow-md p-6 mt-6">
          <div className="flex justify-between items-center mb-4 flex-wrap gap-2">
            <h2 className="text-xl font-semibold text-gray-700 flex items-center gap-2">
              <ImageIcon size={22} />Rename &amp; Download Movie Images
            </h2>
            <div className="flex gap-2">
              <label className="bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700 transition flex items-center gap-2 cursor-pointer">
                <Upload size={18} />Upload Images
                <input type="file" accept="image/*" multiple onChange={handleImageUpload} className="hidden" />
              </label>
              {uploadedImages.length > 0 && (
                <>
                  <button
                    onClick={downloadAllAsZip}
                    className="bg-green-600 text-white py-2 px-4 rounded-md hover:bg-green-700 transition flex items-center gap-2"
                  >
                    <Archive size={18} />Download All (ZIP)
                  </button>
                  <button
                    onClick={clearAllImages}
                    className="bg-gray-500 text-white py-2 px-4 rounded-md hover:bg-gray-600 transition flex items-center gap-2"
                  >
                    <Trash2 size={18} />Clear All
                  </button>
                </>
              )}
            </div>
          </div>

          <p className="text-sm text-gray-600 mb-4">
            Upload images like &quot;Amazon Obhijaan 1920*1080.jpg&quot; or &quot;Power 1080x1920.jpg&quot;. Images match by movie title or contentId, and auto-detect Landscape / Portrait from dimensions.
          </p>

          {uploadedImages.length === 0 ? (
            <div className="border-2 border-dashed border-gray-300 rounded-lg p-10 text-center text-gray-400">
              No images uploaded yet
            </div>
          ) : (
            <div className="space-y-3">
              {uploadedImages.map((img) => {
                const liveFileName = computeMovieImageName(img.matchedContentId, img.orientation);
                return (
                  <div key={img.id} className="border border-gray-200 rounded-lg p-3">
                    <div className="flex items-start gap-4 flex-wrap">
                      <img
                        src={img.previewUrl}
                        alt={img.originalName}
                        className="w-20 h-20 object-contain rounded border border-gray-200 bg-gray-50 flex-shrink-0"
                      />

                      <div className="flex-1 min-w-[200px]">
                        <div className="text-sm font-medium text-gray-800 break-words">{img.originalName}</div>
                        <div className="text-xs text-gray-500 mt-0.5">
                          {img.width && img.height ? `${img.width} x ${img.height}` : 'Unknown size'}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 flex-shrink-0">
                        <button
                          onClick={() => downloadImage(img)}
                          disabled={!liveFileName}
                          className={`p-2 rounded-md ${
                            liveFileName ? 'text-blue-600 hover:bg-blue-50' : 'text-gray-300 cursor-not-allowed'
                          }`}
                          title="Download"
                        >
                          <Download size={18} />
                        </button>
                        <button
                          onClick={() => removeImage(img.id)}
                          className="p-2 rounded-md text-red-600 hover:bg-red-50"
                          title="Remove"
                        >
                          <Trash2 size={18} />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap mt-3">
                      <select
                        value={img.matchedContentId || ''}
                        onChange={(e) =>
                          updateImageOverride(
                            img.id,
                            'matchedContentId',
                            e.target.value === '' ? null : e.target.value
                          )
                        }
                        className="text-sm px-2 py-1 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        <option value="">No match</option>
                        {movieData.map((row, idx) => (
                          <option key={`${row.contentId}-${idx}`} value={row.contentId}>
                            {row.title || row.contentId} ({row.contentId})
                          </option>
                        ))}
                      </select>

                      <button
                        onClick={() => updateImageOverride(img.id, 'orientation', 'Landscape')}
                        className={`text-xs px-2 py-1 rounded-md border ${
                          img.orientation === 'Landscape'
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-white text-gray-600 border-gray-300'
                        }`}
                      >
                        Landscape
                      </button>
                      <button
                        onClick={() => updateImageOverride(img.id, 'orientation', 'Portrait')}
                        className={`text-xs px-2 py-1 rounded-md border ${
                          img.orientation === 'Portrait'
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-white text-gray-600 border-gray-300'
                        }`}
                      >
                        Portrait
                      </button>
                    </div>

                    <div className="mt-2">
                      {liveFileName ? (
                        <div className="text-sm text-green-700 font-medium break-words">✓ {liveFileName}</div>
                      ) : (
                        <div className="text-sm text-red-600 font-medium">No match — select a movie above</div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default MoviesManager;
