import React, { useState, useRef, useEffect } from 'react';
import {
  Download, Plus, Trash2, Upload, Save, Grid, Edit2, Check, X, Archive,
  Image as ImageIcon, FileSpreadsheet, Tv, ChevronDown, Layers, Film
} from 'lucide-react';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import {
  normalizeText,
  formatDate,
  parseEpisodeNumbers,
  parseDurationsList,
  getImageDimensions,
  parseCSV,
  rowsToCSVString,
  exportRowsToCSV,
  exportRowsToXLS,
  LANGUAGE_OPTIONS,
  GENRE_OPTIONS
} from '../utils/contentHelpers';

const BRAND_HEADERS = [
  'contentId', 'provider', 'showType', 'keywords', 'posterImageUrl',
  'boxCoverImageUrl', 'languages', 'title', 'description', 'genre', 'ageRating'
];

const BRAND_DATA_KEYS = [...BRAND_HEADERS];

const SERIES_HEADERS = [
  'contentId', 'provider', 'showType', 'keywords', 'posterImageUrl',
  'boxCoverImageUrl', 'languages', 'title', 'description', 'genre',
  'customTitle', 'season', 'brandId', 'ageRating'
];

const SERIES_DATA_KEYS = [...SERIES_HEADERS];

const EPISODE_HEADERS = [
  'contentId', 'provider', 'showType', 'keywords', 'yearOfRelease',
  'duration(sec)', 'posterImageUrl', 'boxCoverImageUrl', 'languages',
  'title', 'customTitle', 'description', 'actor', 'director', 'genre',
  'expiryDate', 'contractName', 'seriesId', 'episodeId', 'ageRating',
  'isHd', 'filename', 'subtitles', 'is_free', 'audiofilename'
];

const EPISODE_DATA_KEYS = [
  'contentId', 'provider', 'showType', 'keywords', 'yearOfRelease',
  'duration', 'posterImageUrl', 'boxCoverImageUrl', 'languages',
  'title', 'customTitle', 'description', 'actor', 'director', 'genre',
  'expiryDate', 'contractName', 'seriesId', 'episodeId', 'ageRating',
  'isHd', 'filename', 'subtitles', 'is_free', 'audiofilename'
];

const DEFAULT_WIDTHS = {
  actions: 75,
  contentId: 170,
  provider: 110,
  showType: 110,
  keywords: 240,
  yearOfRelease: 110,
  duration: 120,
  posterImageUrl: 220,
  boxCoverImageUrl: 220,
  languages: 110,
  title: 180,
  customTitle: 180,
  description: 320,
  actor: 220,
  director: 170,
  genre: 160,
  expiryDate: 120,
  contractName: 120,
  season: 90,
  brandId: 170,
  seriesId: 160,
  episodeId: 100,
  ageRating: 100,
  isHd: 80,
  filename: 180,
  subtitles: 120,
  is_free: 90,
  audiofilename: 140
};

const combineKeywords = (prefix, restKeywords, padEpNumber = null) => {
  const cleanPrefix = (prefix || '').trim();
  const cleanRest = (restKeywords || '').trim();
  if (!cleanPrefix) return cleanRest;
  const tag = padEpNumber !== null
    ? `${cleanPrefix}${String(padEpNumber).padStart(2, '0')}`
    : cleanPrefix;
  if (!cleanRest) return tag;
  const firstToken = cleanRest.split(',')[0].trim().toLowerCase();
  if (firstToken === tag.toLowerCase()) return cleanRest;
  return `${tag}, ${cleanRest}`;
};

const extractImagePrefixFromUrl = (url, fallback) => {
  if (!url) return fallback;
  const match = url.match(/^(.*?)_(?:Series|S\d+(?:E\d+)?)_(?:poster|box)\./i);
  return match ? match[1] : fallback;
};

/**
 * Reusable inline-editable table for Brands, Series, and Episodes datasets.
 */
const EditableDataTable = ({
  title,
  subtitle,
  rows,
  onChangeCell,
  onDeleteRow,
  headers,
  dataKeys,
  exportPrefix,
  isActive
}) => {
  const [editingCell, setEditingCell] = useState({ index: null, field: null, value: '' });
  const [columnWidths, setColumnWidths] = useState(DEFAULT_WIDTHS);
  const [resizing, setResizing] = useState(null);
  const tableRef = useRef(null);
  const topScrollRef = useRef(null);
  const bottomScrollRef = useRef(null);
  const [tableScrollWidth, setTableScrollWidth] = useState(0);
  const isSyncingScroll = useRef(false);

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
  }, [rows, columnWidths, isActive]);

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

  const saveCellEdit = () => {
    if (editingCell.index !== null && editingCell.field) {
      onChangeCell(editingCell.index, editingCell.field, editingCell.value);
      setEditingCell({ index: null, field: null, value: '' });
    }
  };

  const cancelCellEdit = () => setEditingCell({ index: null, field: null, value: '' });

  if (!rows || rows.length === 0) return null;

  return (
    <div className="bg-white rounded-lg shadow-md p-6 mb-6">
      <div className="flex justify-between items-center mb-3 flex-wrap gap-2">
        <div>
          <h3 className="text-xl font-semibold text-gray-700">
            {title} ({rows.length} {rows.length === 1 ? 'row' : 'rows'})
          </h3>
          {subtitle && <p className="text-xs text-gray-500 mt-0.5">{subtitle}</p>}
        </div>
        <div className="flex gap-2 flex-wrap">
          <button
            onClick={() => exportRowsToCSV(rows, headers, dataKeys, exportPrefix)}
            className="bg-green-600 text-white py-2 px-4 rounded-md hover:bg-green-700 transition flex items-center gap-2 text-sm"
          >
            <Download size={16} />Export CSV
          </button>
          <button
            onClick={() => exportRowsToXLS(rows, headers, dataKeys, exportPrefix)}
            className="bg-emerald-600 text-white py-2 px-4 rounded-md hover:bg-emerald-700 transition flex items-center gap-2 text-sm"
          >
            <Download size={16} />Export XLSX
          </button>
        </div>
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
                Actions
                <div
                  className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-blue-500 z-10"
                  onMouseDown={(e) => setResizing({ column: 'actions', startX: e.clientX, startWidth: columnWidths.actions })}
                />
              </th>
              {dataKeys.map((key, colIdx) => (
                <th
                  key={key}
                  className="border border-gray-300 px-2 py-2 text-left font-semibold relative"
                  style={{ width: `${columnWidths[key] || 150}px` }}
                >
                  {headers[colIdx]}
                  <div
                    className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-blue-500 z-10"
                    onMouseDown={(e) =>
                      setResizing({ column: key, startX: e.clientX, startWidth: columnWidths[key] || 150 })
                    }
                  />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={rowIndex} className="hover:bg-gray-50">
                <td className="border border-gray-300 px-2 py-1" style={{ width: `${columnWidths.actions}px` }}>
                  <button
                    onClick={() => onDeleteRow(rowIndex)}
                    className="text-red-600 hover:text-red-800"
                    title="Delete row"
                  >
                    <Trash2 size={16} />
                  </button>
                </td>
                {dataKeys.map((key) => {
                  const isEditing = editingCell.index === rowIndex && editingCell.field === key;
                  const width = columnWidths[key] || 150;
                  if (isEditing) {
                    return (
                      <td key={key} className="border border-gray-300 px-2 py-1" style={{ width: `${width}px` }}>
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
                        />
                      </td>
                    );
                  }
                  const val = row[key] || '';
                  return (
                    <td
                      key={key}
                      className="border border-gray-300 px-2 py-1 cursor-pointer hover:bg-gray-100"
                      style={{ width: `${width}px`, maxWidth: `${width}px`, height: '36px' }}
                      onClick={() => setEditingCell({ index: rowIndex, field: key, value: val })}
                      title={val}
                    >
                      <div className="px-1 py-1 truncate whitespace-nowrap overflow-hidden">{val}</div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

/**
 * Drama & TV Shows metadata builder supporting New Drama (Brands + Series + Episodes)
 * and Already Existing Drama (Episodes file only).
 */
const DramaManager = ({ isActive = true }) => {
  const [dramaMode, setDramaMode] = useState(null); // null | 'new' | 'existing'

  // Core Drama fields
  const [dramaTitle, setDramaTitle] = useState('');
  const [season, setSeason] = useState('1');
  const [customSeriesId, setCustomSeriesId] = useState('');
  const [imagePrefix, setImagePrefix] = useState('');
  const [episodesInput, setEpisodesInput] = useState('');

  // Shared metadata
  const [provider, setProvider] = useState('AkashGo');
  const [showType, setShowType] = useState('TV_SHOWS');
  const [languages, setLanguages] = useState('Hindi');
  const [ageRating, setAgeRating] = useState('U/A');
  const [selectedGenres, setSelectedGenres] = useState(['Romance', 'Drama']);
  const [showGenresMenu, setShowGenresMenu] = useState(false);
  const [genreSearch, setGenreSearch] = useState('');
  const [keywords, setKeywords] = useState('');
  const [episodeKeywordPrefix, setEpisodeKeywordPrefix] = useState('');
  const [description, setDescription] = useState('');

  // Episode-specific fields
  const [yearOfRelease, setYearOfRelease] = useState('2026');
  const [durationsInput, setDurationsInput] = useState('');
  const [actor, setActor] = useState('');
  const [director, setDirector] = useState('');
  const [expiryDate, setExpiryDate] = useState('2099-12-31');
  const [contractName, setContractName] = useState('Premium');
  const [isHd, setIsHd] = useState('HD');
  const [isFree, setIsFree] = useState('FALSE');
  const [subtitles, setSubtitles] = useState('');
  const [audiofilename, setAudiofilename] = useState('');

  const genresDropdownRef = useRef(null);

  // Generated datasets
  const [brandData, setBrandData] = useState([]);
  const [seriesData, setSeriesData] = useState([]);
  const [episodeData, setEpisodeData] = useState([]);

  // Saved sheets state
  const [savedSheets, setSavedSheets] = useState([]);
  const [currentSheetName, setCurrentSheetName] = useState('');
  const [isEditingName, setIsEditingName] = useState(false);
  const [editedSheetName, setEditedSheetName] = useState('');
  const [showSheetMenu, setShowSheetMenu] = useState(false);
  const [viewMode, setViewMode] = useState('form');

  // Image renaming state
  const [uploadedImages, setUploadedImages] = useState([]);

  useEffect(() => {
    try {
      const sheets = localStorage.getItem('savedDramaSheets');
      if (sheets) setSavedSheets(JSON.parse(sheets));
    } catch (error) {
      console.error('Error loading saved drama sheets:', error);
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('savedDramaSheets', JSON.stringify(savedSheets));
    } catch (error) {
      console.error('Error saving drama sheets:', error);
    }
  }, [savedSheets]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (genresDropdownRef.current && !genresDropdownRef.current.contains(e.target)) {
        setShowGenresMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const genreString = selectedGenres.join(', ');
  const toggleGenre = (genre) => {
    setSelectedGenres((prev) =>
      prev.includes(genre) ? prev.filter((g) => g !== genre) : [...prev, genre]
    );
  };

  const cleanTitle = dramaTitle.trim();
  const baseId = normalizeText(cleanTitle);
  const cleanSeason = (season || '1').toString().trim() || '1';
  const defaultSeriesId = baseId ? `${baseId}_S${cleanSeason}` : '';
  const resolvedSeriesId =
    dramaMode === 'existing' && customSeriesId.trim()
      ? customSeriesId.trim()
      : defaultSeriesId;
  const resolvedBrandId = baseId ? `${baseId}_Series` : '';
  const resolvedImageBase = normalizeText(imagePrefix) || baseId || resolvedSeriesId.replace(/_S\d+$/i, '');
  const parsedEpisodes = parseEpisodeNumbers(episodesInput);
  const parsedDurations = parseDurationsList(durationsInput);

  const handleGenerate = () => {
    if (!dramaMode) return alert('Please select New Drama or Already Existing Drama first');
    if (!cleanTitle) return alert('Please enter the Drama Title');
    if (!resolvedSeriesId) return alert('Please enter a valid Drama Title or Series ID');
    if (parsedEpisodes.length === 0) {
      return alert('Please enter at least one Episode number or range (e.g. 7, 8 or 1-10)');
    }

    const baseKeywords = combineKeywords(episodeKeywordPrefix, keywords, null);

    if (dramaMode === 'new') {
      const brandRow = {
        contentId: resolvedBrandId,
        provider,
        showType,
        keywords: baseKeywords,
        posterImageUrl: `${resolvedImageBase}_Series_poster.jpg`,
        boxCoverImageUrl: `${resolvedImageBase}_Series_box.jpg`,
        languages,
        title: cleanTitle,
        description,
        genre: genreString,
        ageRating
      };

      const seasonTitle = `${cleanTitle} S${cleanSeason}`;
      const seriesRow = {
        contentId: resolvedSeriesId,
        provider,
        showType,
        keywords: baseKeywords,
        posterImageUrl: `${resolvedImageBase}_S${cleanSeason}_poster.jpg`,
        boxCoverImageUrl: `${resolvedImageBase}_S${cleanSeason}_box.jpg`,
        languages,
        title: seasonTitle,
        description,
        genre: genreString,
        customTitle: seasonTitle,
        season: cleanSeason,
        brandId: resolvedBrandId,
        ageRating
      };

      setBrandData((prev) => [...prev, brandRow]);
      setSeriesData((prev) => [...prev, seriesRow]);
    }

    const newEpisodeRows = parsedEpisodes.map((epNum, idx) => {
      const epContentId = `${resolvedSeriesId}E${epNum}`;
      const durationVal =
        parsedDurations.length === 1
          ? parsedDurations[0]
          : (parsedDurations[idx] ?? '');

      return {
        contentId: epContentId,
        provider,
        showType,
        keywords: combineKeywords(episodeKeywordPrefix, keywords, epNum),
        yearOfRelease,
        duration: durationVal,
        posterImageUrl: `${resolvedImageBase}_S${cleanSeason}E${epNum}_poster.jpg`,
        boxCoverImageUrl: `${resolvedImageBase}_S${cleanSeason}E${epNum}_box.jpg`,
        languages,
        title: cleanTitle,
        customTitle: `${cleanTitle} S${cleanSeason} E${epNum}`,
        description,
        actor,
        director,
        genre: genreString,
        expiryDate: expiryDate ? formatDate(expiryDate) : '',
        contractName,
        seriesId: resolvedSeriesId,
        episodeId: String(epNum),
        ageRating,
        isHd,
        filename: `${epContentId}.mp4`,
        subtitles,
        is_free: isFree,
        audiofilename
      };
    });

    setEpisodeData((prev) => [...prev, ...newEpisodeRows]);

    setTimeout(() => {
      const tableEl = document.getElementById('drama-tables-section');
      if (tableEl) tableEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);
  };

  // CSV Import (auto-detects Brands, Series, or Episodes by header columns)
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
      const getCol = (names) => fileHeaders.findIndex((h) => names.includes(h));
      const mapRow = (rawRow, keys) => {
        const obj = {};
        keys.forEach((key) => {
          const candidates =
            key === 'duration' ? ['duration(sec)', 'duration'] : [key.toLowerCase()];
          const idx = getCol(candidates);
          obj[key] = idx >= 0 ? (rawRow[idx] ?? '') : '';
        });
        return obj;
      };

      const isEpisodeCsv = fileHeaders.includes('episodeid') || fileHeaders.includes('seriesid');
      const isSeriesCsv = !isEpisodeCsv && (fileHeaders.includes('brandid') || fileHeaders.includes('season'));

      if (isEpisodeCsv) {
        const rows = parsed.slice(1).map((r) => mapRow(r, EPISODE_DATA_KEYS));
        if (!dramaMode) setDramaMode('existing');
        setEpisodeData((prev) => [...prev, ...rows]);
        if (!dramaTitle && rows[0]) {
          prefillFormFromRow(rows[0], 'episode');
        }
      } else if (isSeriesCsv) {
        const rows = parsed.slice(1).map((r) => mapRow(r, SERIES_DATA_KEYS));
        if (dramaMode === 'existing') {
          if (rows[0]) prefillFormFromRow(rows[0], 'series');
          alert('✅ Existing series metadata loaded into the form! Enter episode numbers to generate episodes.');
        } else {
          setDramaMode('new');
          setSeriesData((prev) => [...prev, ...rows]);
          if (!dramaTitle && rows[0]) prefillFormFromRow(rows[0], 'series');
        }
      } else {
        const rows = parsed.slice(1).map((r) => mapRow(r, BRAND_DATA_KEYS));
        setDramaMode('new');
        setBrandData((prev) => [...prev, ...rows]);
        if (!dramaTitle && rows[0]) prefillFormFromRow(rows[0], 'brand');
      }
    } catch (err) {
      console.error('Error importing Drama CSV:', err);
      alert('Failed to parse CSV file');
    } finally {
      e.target.value = '';
    }
  };

  const prefillFormFromRow = (row, type) => {
    const rawTitle = row.title || '';
    const strippedTitle = type === 'series' ? rawTitle.replace(/\s+S\d+$/i, '').trim() : rawTitle;
    if (strippedTitle) setDramaTitle(strippedTitle);
    if (row.provider) setProvider(row.provider);
    if (row.showType) setShowType(row.showType);
    if (row.keywords) setKeywords(row.keywords);
    if (row.languages && LANGUAGE_OPTIONS.includes(row.languages)) setLanguages(row.languages);
    if (row.description) setDescription(row.description);
    if (row.ageRating) setAgeRating(row.ageRating);
    if (row.genre) {
      setSelectedGenres(row.genre.split(',').map((g) => g.trim()).filter(Boolean));
    }
    const inferredPrefix = extractImagePrefixFromUrl(row.posterImageUrl, '');
    if (inferredPrefix && inferredPrefix !== normalizeText(strippedTitle)) {
      setImagePrefix(inferredPrefix);
    }
    if (type === 'series') {
      if (row.season) setSeason(row.season);
      if (row.contentId) setCustomSeriesId(row.contentId);
    }
    if (type === 'episode') {
      if (row.seriesId) {
        setCustomSeriesId(row.seriesId);
        const sMatch = row.seriesId.match(/_S(\d+)$/i);
        if (sMatch) setSeason(sMatch[1]);
      }
      if (row.yearOfRelease) setYearOfRelease(row.yearOfRelease);
      if (row.actor) setActor(row.actor);
      if (row.director) setDirector(row.director);
      if (row.contractName) setContractName(row.contractName);
      if (row.isHd) setIsHd(row.isHd);
      if (row.is_free) setIsFree(row.is_free);
    }
  };

  // Export all 3 CSV files in one ZIP for New Drama mode
  const downloadAllThreeCSVsAsZip = async () => {
    if (brandData.length === 0 && seriesData.length === 0 && episodeData.length === 0) {
      return alert('No drama data to export');
    }
    const zip = new JSZip();
    const stamp = Date.now();
    if (brandData.length > 0) {
      zip.file(`brands_insert_${stamp}.csv`, rowsToCSVString(brandData, BRAND_HEADERS, BRAND_DATA_KEYS));
    }
    if (seriesData.length > 0) {
      zip.file(`series_insert_${stamp}.csv`, rowsToCSVString(seriesData, SERIES_HEADERS, SERIES_DATA_KEYS));
    }
    if (episodeData.length > 0) {
      zip.file(`episodes_insert_${stamp}.csv`, rowsToCSVString(episodeData, EPISODE_HEADERS, EPISODE_DATA_KEYS));
    }
    const blob = await zip.generateAsync({ type: 'blob' });
    saveAs(blob, `${baseId || 'drama'}_metadata_${stamp}.zip`);
  };

  // Saved Sheets management
  const saveCurrentSheet = () => {
    if (episodeData.length === 0 && brandData.length === 0 && seriesData.length === 0) {
      return alert('No drama data to save');
    }
    const sheetName = currentSheetName || `${cleanTitle || 'Drama'}_${Date.now()}`;
    const sheet = {
      name: sheetName,
      dramaMode: dramaMode || 'new',
      brandData,
      seriesData,
      episodeData,
      meta: {
        dramaTitle, season, customSeriesId, imagePrefix, provider, showType,
        languages, ageRating, selectedGenres, keywords, episodeKeywordPrefix,
        description, yearOfRelease, actor, director, expiryDate, contractName,
        isHd, isFree, subtitles, audiofilename
      },
      timestamp: Date.now()
    };

    const existingIndex = savedSheets.findIndex((s) => s.name === sheetName);
    const updatedSheets =
      existingIndex >= 0
        ? savedSheets.map((s, idx) => (idx === existingIndex ? sheet : s))
        : [...savedSheets, sheet];

    setSavedSheets(updatedSheets);
    setCurrentSheetName(sheetName);
    alert(existingIndex >= 0 ? '✅ Drama sheet updated successfully!' : '✅ Drama sheet saved successfully!');
  };

  const loadSheet = (sheetName, asExistingMode = false) => {
    const sheet = savedSheets.find((s) => s.name === sheetName);
    if (!sheet) return;
    if (sheet.meta) {
      setDramaTitle(sheet.meta.dramaTitle || '');
      setSeason(sheet.meta.season || '1');
      setCustomSeriesId(sheet.meta.customSeriesId || '');
      setImagePrefix(sheet.meta.imagePrefix || '');
      setProvider(sheet.meta.provider || 'AkashGo');
      setShowType(sheet.meta.showType || 'TV_SHOWS');
      setLanguages(sheet.meta.languages || 'Hindi');
      setAgeRating(sheet.meta.ageRating || 'U/A');
      setSelectedGenres(sheet.meta.selectedGenres || ['Romance', 'Drama']);
      setKeywords(sheet.meta.keywords || '');
      setEpisodeKeywordPrefix(sheet.meta.episodeKeywordPrefix || '');
      setDescription(sheet.meta.description || '');
      setYearOfRelease(sheet.meta.yearOfRelease || '2026');
      setActor(sheet.meta.actor || '');
      setDirector(sheet.meta.director || '');
      setExpiryDate(sheet.meta.expiryDate || '2099-12-31');
      setContractName(sheet.meta.contractName || 'Premium');
      setIsHd(sheet.meta.isHd || 'HD');
      setIsFree(sheet.meta.isFree || 'FALSE');
      setSubtitles(sheet.meta.subtitles || '');
      setAudiofilename(sheet.meta.audiofilename || '');
    }
    if (asExistingMode) {
      setDramaMode('existing');
      setBrandData([]);
      setSeriesData([]);
      setEpisodeData([]);
    } else {
      setDramaMode(sheet.dramaMode || 'new');
      setBrandData(sheet.brandData || []);
      setSeriesData(sheet.seriesData || []);
      setEpisodeData(sheet.episodeData || []);
    }
    setCurrentSheetName(asExistingMode ? '' : sheetName);
    setShowSheetMenu(false);
    setViewMode('form');
  };

  const deleteSheet = (sheetName, e) => {
    e.stopPropagation();
    if (!window.confirm(`Delete "${sheetName}"?`)) return;
    setSavedSheets((prev) => prev.filter((s) => s.name !== sheetName));
    if (currentSheetName === sheetName) {
      setBrandData([]);
      setSeriesData([]);
      setEpisodeData([]);
      setCurrentSheetName('');
    }
  };

  const createNewSheet = () => {
    setBrandData([]);
    setSeriesData([]);
    setEpisodeData([]);
    setCurrentSheetName('');
    setDramaMode(null);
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

  const updateRowCell = (setter) => (index, field, value) => {
    setter((prev) => prev.map((r, i) => (i === index ? { ...r, [field]: value } : r)));
  };

  const deleteRow = (setter) => (index) => {
    setter((prev) => prev.filter((_, i) => i !== index));
  };

  // Combined image target items (in Existing mode only Episodes; in New mode Brands + Series + Episodes)
  const imageTargetRows = [
    ...(dramaMode === 'new' ? brandData.map((r) => ({ ...r, _kind: 'Brand' })) : []),
    ...(dramaMode === 'new' ? seriesData.map((r) => ({ ...r, _kind: 'Series' })) : []),
    ...episodeData.map((r) => ({ ...r, _kind: 'Episode' }))
  ];

  const findMatchingDramaContentId = (namePrefix) => {
    const clean = namePrefix || '';
    const epMatch = clean.match(/S\d+E(\d+)/i) || clean.match(/(?:^|[^a-z])(?:ep|e)0*(\d+)(?:[^a-z0-9]|$)/i);
    if (epMatch) {
      const epNum = String(parseInt(epMatch[1], 10));
      const matchedEp = episodeData.find((r) => String(r.episodeId) === epNum);
      if (matchedEp) return matchedEp.contentId;
    }

    const norm = normalizeText(clean).toLowerCase();
    if (dramaMode === 'new') {
      if (/series/i.test(clean) && brandData[0]) return brandData[0].contentId;
      if (/s\d+/i.test(clean) && !/e\d+/i.test(clean) && seriesData[0]) return seriesData[0].contentId;
    }

    const directMatch = imageTargetRows.find((r) => {
      const idNorm = normalizeText(r.contentId).toLowerCase();
      return idNorm && (norm.includes(idNorm) || idNorm.includes(norm));
    });
    return directMatch ? directMatch.contentId : null;
  };

  const computeDramaImageName = (matchedContentId, slot) => {
    if (!matchedContentId) return '';
    const row = imageTargetRows.find((r) => r.contentId === matchedContentId);
    if (!row) return '';
    return slot === 'box' ? row.boxCoverImageUrl : row.posterImageUrl;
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

      let slot = 'poster';
      if (/box/i.test(noExt)) slot = 'box';
      else if (/poster/i.test(noExt)) slot = 'poster';
      else if (width && height && width > height) slot = 'box';

      newEntries.push({
        id: Date.now() + '_' + Math.random().toString(36).slice(2),
        file,
        originalName: file.name,
        previewUrl: URL.createObjectURL(file),
        width,
        height,
        slot,
        matchedContentId: findMatchingDramaContentId(prefix)
      });
    }

    setUploadedImages((prev) => [...prev, ...newEntries]);
    e.target.value = '';
  };

  const updateImageOverride = (id, field, value) => {
    setUploadedImages((prev) => prev.map((img) => (img.id === id ? { ...img, [field]: value } : img)));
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
    const fileName = computeDramaImageName(img.matchedContentId, img.slot);
    if (!fileName) return alert('No matching drama item selected for this image.');
    const url = URL.createObjectURL(img.file);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadAllImagesAsZip = async () => {
    const ready = uploadedImages
      .map((img) => ({ img, fileName: computeDramaImageName(img.matchedContentId, img.slot) }))
      .filter((entry) => entry.fileName);
    if (ready.length === 0) return alert('No matched images to download yet.');
    const zip = new JSZip();
    ready.forEach((entry) => zip.file(entry.fileName, entry.img.file));
    const blob = await zip.generateAsync({ type: 'blob' });
    saveAs(blob, `${baseId || 'drama'}_images_${Date.now()}.zip`);
  };

  const hasAnyTableRows =
    episodeData.length > 0 || (dramaMode === 'new' && (brandData.length > 0 || seriesData.length > 0));

  if (viewMode === 'grid') {
    return (
      <div>
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-2xl font-bold text-gray-800">All Saved Drama Sheets</h2>
          <button
            onClick={() => setViewMode('form')}
            className="bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700 transition"
          >
            Back to Form
          </button>
        </div>

        {savedSheets.length === 0 ? (
          <div className="bg-white rounded-lg shadow-md p-12 text-center">
            <p className="text-gray-500 text-lg">No saved drama sheets yet</p>
            <button
              onClick={() => setViewMode('form')}
              className="mt-4 bg-blue-600 text-white py-2 px-6 rounded-md hover:bg-blue-700 transition"
            >
              Create Your First Drama Sheet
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
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-gray-600">Mode:</span>
                      <span className="font-semibold text-gray-800">
                        {sheet.dramaMode === 'existing' ? 'Existing (Episodes only)' : 'New Drama (3 files)'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-600">Episodes:</span>
                      <span className="font-semibold text-gray-800">{sheet.episodeData?.length || 0}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-600">Last Modified:</span>
                      <span className="font-semibold text-gray-800">
                        {new Date(sheet.timestamp).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                  <div className="mt-4 pt-4 border-t border-gray-200 flex gap-2">
                    <button className="flex-1 bg-blue-600 text-white py-2 px-3 rounded-md hover:bg-blue-700 transition text-sm">
                      Open Sheet
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        loadSheet(sheet.name, true);
                      }}
                      className="bg-amber-600 text-white py-2 px-3 rounded-md hover:bg-amber-700 transition text-sm"
                      title="Prefill metadata to add new episodes"
                    >
                      + Add Episodes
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
          <Tv size={22} className="text-blue-600" />
          <span className="text-lg font-semibold">Drama &amp; TV Shows Metadata Builder</span>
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
              <div className="absolute right-0 mt-2 w-72 bg-white rounded-lg shadow-lg border border-gray-200 z-50">
                <div className="p-2">
                  <button
                    onClick={createNewSheet}
                    className="w-full text-left px-3 py-2 hover:bg-blue-50 rounded flex items-center gap-2 text-blue-600 font-medium"
                  >
                    <Plus size={16} />Create New Sheet
                  </button>
                  {savedSheets.length > 0 && (
                    <div className="border-t border-gray-200 mt-2 pt-2">
                      <div className="text-xs text-gray-500 px-3 py-1 font-medium">SAVED DRAMA SHEETS</div>
                      {savedSheets.map((sheet) => (
                        <div key={sheet.name} className="flex items-center gap-2 px-3 py-2 hover:bg-gray-50 rounded group">
                          <button onClick={() => loadSheet(sheet.name)} className="flex-1 text-left text-sm">
                            <div className="font-medium text-gray-800">{sheet.name}</div>
                            <div className="text-xs text-gray-500">
                              {sheet.episodeData?.length || 0} episodes
                            </div>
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
                  if (e.key === 'Escape') setIsEditingName(false);
                }}
                className="flex-1 px-3 py-1 border border-blue-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                autoFocus
              />
              <button onClick={saveSheetName} className="text-green-600 hover:text-green-800" title="Save">
                <Check size={20} />
              </button>
              <button onClick={() => setIsEditingName(false)} className="text-red-600 hover:text-red-800" title="Cancel">
                <X size={20} />
              </button>
            </div>
          ) : (
            <>
              <span className="text-sm text-blue-800">
                Current Drama Sheet: <strong>{currentSheetName}</strong>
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

      {/* Step 1: Ask User — New Drama or Already Existing Drama */}
      <div className="bg-white rounded-lg shadow-md p-6 mb-6 border-l-4 border-blue-600">
        <h2 className="text-lg font-semibold text-gray-800 mb-1">
          Is this a New Drama or an Already Existing Drama?
        </h2>
        <p className="text-sm text-gray-500 mb-4">
          New Drama creates all 3 files (Brands, Series &amp; Episodes). Already Existing Drama creates only the Episodes file.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => setDramaMode('new')}
            className={`text-left p-4 rounded-lg border-2 transition flex items-start gap-3 ${
              dramaMode === 'new'
                ? 'border-blue-600 bg-blue-50 shadow-sm'
                : 'border-gray-200 hover:border-blue-300 hover:bg-gray-50'
            }`}
          >
            <div className={`p-2 rounded-lg ${dramaMode === 'new' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600'}`}>
              <Layers size={20} />
            </div>
            <div>
              <div className="font-semibold text-gray-800">New Drama</div>
              <div className="text-xs text-gray-600 mt-0.5">
                Generate all 3 files: Brands, Series &amp; Episodes
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setDramaMode('existing')}
            className={`text-left p-4 rounded-lg border-2 transition flex items-start gap-3 ${
              dramaMode === 'existing'
                ? 'border-blue-600 bg-blue-50 shadow-sm'
                : 'border-gray-200 hover:border-blue-300 hover:bg-gray-50'
            }`}
          >
            <div className={`p-2 rounded-lg ${dramaMode === 'existing' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600'}`}>
              <Film size={20} />
            </div>
            <div>
              <div className="font-semibold text-gray-800">Already Existing Drama</div>
              <div className="text-xs text-gray-600 mt-0.5">
                Generate only the Episodes file (episodes_insert)
              </div>
            </div>
          </button>
        </div>
      </div>

      {/* Step 2: Drama Form (shown after choosing New or Existing) */}
      {dramaMode && (
        <div className="bg-white rounded-lg shadow-md p-6 mb-6">
          <div className="flex justify-between items-center mb-4 flex-wrap gap-2">
            <h2 className="text-xl font-semibold text-gray-700">
              {dramaMode === 'new'
                ? 'New Drama Details (Generates Brands + Series + Episodes)'
                : 'Existing Drama — New Episodes Details (Episodes File Only)'}
            </h2>
            {dramaMode === 'existing' && savedSheets.length > 0 && (
              <select
                defaultValue=""
                onChange={(e) => {
                  if (e.target.value) loadSheet(e.target.value, true);
                  e.target.value = '';
                }}
                aria-label="Prefill from saved drama"
                className="text-sm px-3 py-1.5 border border-gray-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Prefill from saved drama...</option>
                {savedSheets.map((s) => (
                  <option key={s.name} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Drama Title *</label>
              <input
                type="text"
                value={dramaTitle}
                onChange={(e) => setDramaTitle(e.target.value)}
                placeholder="e.g. Aangan"
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Season</label>
              <input
                type="text"
                value={season}
                onChange={(e) => setSeason(e.target.value)}
                placeholder="1"
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {dramaMode === 'existing' ? (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Existing Series ID (auto if blank)
                </label>
                <input
                  type="text"
                  value={customSeriesId}
                  onChange={(e) => setCustomSeriesId(e.target.value)}
                  placeholder={defaultSeriesId || 'e.g. Aangan_S1'}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            ) : (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Image Prefix (optional)
                </label>
                <input
                  type="text"
                  value={imagePrefix}
                  onChange={(e) => setImagePrefix(e.target.value)}
                  placeholder={baseId ? `Default: ${baseId} (e.g. Aangan1)` : 'e.g. Aangan1'}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            )}

            {dramaMode === 'existing' && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Image Prefix (optional)
                </label>
                <input
                  type="text"
                  value={imagePrefix}
                  onChange={(e) => setImagePrefix(e.target.value)}
                  placeholder={resolvedImageBase ? `Default: ${resolvedImageBase}` : 'e.g. Aangan1'}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            )}

            <div className={dramaMode === 'existing' ? 'md:col-span-2' : 'md:col-span-2 lg:col-span-2'}>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Episodes (numbers or ranges) *
              </label>
              <input
                type="text"
                value={episodesInput}
                onChange={(e) => setEpisodesInput(e.target.value)}
                placeholder="e.g. 7, 8 or 1-10 or 1-5, 7, 8"
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              {resolvedSeriesId && parsedEpisodes.length > 0 && (
                <p className="text-xs text-gray-500 mt-1 truncate">
                  {dramaMode === 'new'
                    ? `Brand: ${resolvedBrandId} | Series: ${resolvedSeriesId} | `
                    : `Series ID: ${resolvedSeriesId} | `}
                  Episodes ({parsedEpisodes.length}):{' '}
                  {parsedEpisodes
                    .slice(0, 4)
                    .map((ep) => `${resolvedSeriesId}E${ep}`)
                    .join(', ')}
                  {parsedEpisodes.length > 4 ? ` +${parsedEpisodes.length - 4} more` : ''}
                </p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Duration(sec) (single or comma-separated)
              </label>
              <input
                type="text"
                value={durationsInput}
                onChange={(e) => setDurationsInput(e.target.value)}
                placeholder="e.g. 2213, 2290"
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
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
              <label className="block text-sm font-medium text-gray-700 mb-1">Show Type</label>
              <input
                type="text"
                value={showType}
                onChange={(e) => setShowType(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Languages</label>
              <select
                value={languages}
                onChange={(e) => setLanguages(e.target.value)}
                aria-label="Drama Languages"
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
              <label className="block text-sm font-medium text-gray-700 mb-1">Age Rating</label>
              <input
                type="text"
                value={ageRating}
                onChange={(e) => setAgeRating(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="relative" ref={genresDropdownRef}>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Genre (Multi-select)
              </label>
              <button
                type="button"
                onClick={() => setShowGenresMenu((prev) => !prev)}
                aria-label="Select Drama Genres"
                className="w-full px-3 py-2 border border-gray-300 rounded-md bg-white text-left flex items-center justify-between gap-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <span className={`truncate text-sm ${selectedGenres.length ? 'text-gray-800' : 'text-gray-400'}`}>
                  {genreString || 'Select genres...'}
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
              <label className="block text-sm font-medium text-gray-700 mb-1">Year of Release</label>
              <input
                type="text"
                value={yearOfRelease}
                onChange={(e) => setYearOfRelease(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Actor</label>
              <input
                type="text"
                value={actor}
                onChange={(e) => setActor(e.target.value)}
                placeholder="e.g. Ahsan Khan, Sajal Ali"
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Director</label>
              <input
                type="text"
                value={director}
                onChange={(e) => setDirector(e.target.value)}
                placeholder="e.g. Ehtisham Uddin"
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
              <label className="block text-sm font-medium text-gray-700 mb-1">Contract Name</label>
              <input
                type="text"
                value={contractName}
                onChange={(e) => setContractName(e.target.value)}
                placeholder="Premium"
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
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
                placeholder="Optional"
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Audio Filename</label>
              <input
                type="text"
                value={audiofilename}
                onChange={(e) => setAudiofilename(e.target.value)}
                placeholder="Optional"
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Episode Keyword Tag Prefix (optional)
              </label>
              <input
                type="text"
                value={episodeKeywordPrefix}
                onChange={(e) => setEpisodeKeywordPrefix(e.target.value)}
                placeholder="e.g. aanganep -> aanganep07"
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Keywords</label>
              <input
                type="text"
                value={keywords}
                onChange={(e) => setKeywords(e.target.value)}
                placeholder="sajalaly, ahadrazamir, ahsankhan, drama, pakistanidrama"
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="col-span-full">
              <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows="2"
                placeholder="Drama synopsis / description..."
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <button
            onClick={handleGenerate}
            className="mt-6 w-full bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700 transition flex items-center justify-center gap-2"
          >
            <Upload size={20} />
            {dramaMode === 'new'
              ? 'Generate Drama Files (Brands, Series & Episodes)'
              : 'Generate Episodes File'}
          </button>
        </div>
      )}

      {/* Generated Tables Section */}
      {dramaMode && hasAnyTableRows && (
        <div id="drama-tables-section">
          <div className="bg-white rounded-lg shadow-md p-4 mb-6 flex justify-between items-center flex-wrap gap-3">
            <div className="text-sm text-gray-600">
              💡 Click any cell in the tables below to edit. Press Enter to save, Escape to cancel.
            </div>
            <div className="flex gap-2 flex-wrap">
              <button
                onClick={saveCurrentSheet}
                className="bg-green-600 text-white py-2 px-4 rounded-md hover:bg-green-700 transition flex items-center gap-2 text-sm"
              >
                <Save size={16} />Save Drama Sheet
              </button>
              {dramaMode === 'new' && (
                <button
                  onClick={downloadAllThreeCSVsAsZip}
                  className="bg-indigo-600 text-white py-2 px-4 rounded-md hover:bg-indigo-700 transition flex items-center gap-2 text-sm"
                >
                  <Archive size={16} />Download All 3 CSVs (ZIP)
                </button>
              )}
            </div>
          </div>

          {dramaMode === 'new' && (
            <>
              <EditableDataTable
                title="1. Brands File"
                subtitle="brands_insert CSV / XLSX"
                rows={brandData}
                onChangeCell={updateRowCell(setBrandData)}
                onDeleteRow={deleteRow(setBrandData)}
                headers={BRAND_HEADERS}
                dataKeys={BRAND_DATA_KEYS}
                exportPrefix="brands_insert_"
                isActive={isActive}
              />

              <EditableDataTable
                title="2. Series File"
                subtitle="series_insert CSV / XLSX"
                rows={seriesData}
                onChangeCell={updateRowCell(setSeriesData)}
                onDeleteRow={deleteRow(setSeriesData)}
                headers={SERIES_HEADERS}
                dataKeys={SERIES_DATA_KEYS}
                exportPrefix="series_insert_"
                isActive={isActive}
              />
            </>
          )}

          <EditableDataTable
            title={dramaMode === 'new' ? '3. Episodes File' : 'Episodes File'}
            subtitle="episodes_insert CSV / XLSX"
            rows={episodeData}
            onChangeCell={updateRowCell(setEpisodeData)}
            onDeleteRow={deleteRow(setEpisodeData)}
            headers={EPISODE_HEADERS}
            dataKeys={EPISODE_DATA_KEYS}
            exportPrefix="episodes_insert_"
            isActive={isActive}
          />
        </div>
      )}

      {/* Rename & Download Drama Images */}
      {dramaMode && imageTargetRows.length > 0 && (
        <div className="bg-white rounded-lg shadow-md p-6 mt-6">
          <div className="flex justify-between items-center mb-4 flex-wrap gap-2">
            <h2 className="text-xl font-semibold text-gray-700 flex items-center gap-2">
              <ImageIcon size={22} />Rename &amp; Download Drama Images
            </h2>
            <div className="flex gap-2">
              <label className="bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700 transition flex items-center gap-2 cursor-pointer">
                <Upload size={18} />Upload Images
                <input type="file" accept="image/*" multiple onChange={handleImageUpload} className="hidden" />
              </label>
              {uploadedImages.length > 0 && (
                <>
                  <button
                    onClick={downloadAllImagesAsZip}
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
            Upload poster and box cover images. They auto-match to Brand, Series, or Episode rows and rename to{' '}
            <code>posterImageUrl</code> (<code>*_poster.jpg</code>) or <code>boxCoverImageUrl</code> (<code>*_box.jpg</code>).
          </p>

          {uploadedImages.length === 0 ? (
            <div className="border-2 border-dashed border-gray-300 rounded-lg p-10 text-center text-gray-400">
              No images uploaded yet
            </div>
          ) : (
            <div className="space-y-3">
              {uploadedImages.map((img) => {
                const liveFileName = computeDramaImageName(img.matchedContentId, img.slot);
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
                        {imageTargetRows.map((row, idx) => (
                          <option key={`${row._kind}-${row.contentId}-${idx}`} value={row.contentId}>
                            [{row._kind}] {row.customTitle || row.title || row.contentId} ({row.contentId})
                          </option>
                        ))}
                      </select>

                      <button
                        onClick={() => updateImageOverride(img.id, 'slot', 'poster')}
                        className={`text-xs px-2 py-1 rounded-md border ${
                          img.slot === 'poster'
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-white text-gray-600 border-gray-300'
                        }`}
                      >
                        Poster (_poster)
                      </button>
                      <button
                        onClick={() => updateImageOverride(img.id, 'slot', 'box')}
                        className={`text-xs px-2 py-1 rounded-md border ${
                          img.slot === 'box'
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-white text-gray-600 border-gray-300'
                        }`}
                      >
                        Box Cover (_box)
                      </button>
                    </div>

                    <div className="mt-2">
                      {liveFileName ? (
                        <div className="text-sm text-green-700 font-medium break-words">✓ {liveFileName}</div>
                      ) : (
                        <div className="text-sm text-red-600 font-medium">No match — select a target row above</div>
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

export default DramaManager;
