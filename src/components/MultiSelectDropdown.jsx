import React, { useState, useEffect, useRef } from 'react';
import { Search, ChevronDown } from 'lucide-react';

export default function MultiSelectDropdown({ options = [], selected = null, onChange, placeholder = 'Filter' }) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const dropdownRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredOptions = options.filter((opt) => String(opt).toLowerCase().includes(search.toLowerCase()));

  // If selected is null, ALL are selected. If [], NONE are selected.
  const activeSelected = selected === null ? options : selected;
  const isAllSelected = activeSelected.length === options.length && options.length > 0;

  const handleToggleSelectAll = () => {
    if (isAllSelected) onChange([]);
    else onChange(null);
  };

  const handleToggleOption = (opt) => {
    let newSelected;
    if (activeSelected.includes(opt)) {
      newSelected = activeSelected.filter((o) => o !== opt);
    } else {
      newSelected = [...activeSelected, opt];
    }

    if (newSelected.length === options.length) onChange(null);
    else onChange(newSelected);
  };

  return (
    <div ref={dropdownRef} style={{ position: 'relative', display: 'inline-block', flex: '1 1 160px', minWidth: 0, maxWidth: '100%' }}>
      <div
        className="btn-secondary"
        style={{ cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}
        onClick={() => setIsOpen(!isOpen)}
      >
        <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '170px' }}>
          {placeholder}: {isAllSelected ? 'All' : `${activeSelected.length} Selected`}
        </span>
        <ChevronDown size={16} style={{ marginLeft: '8px', flexShrink: 0 }} />
      </div>

      {isOpen && (
        <div
          className="dropdown-popover-panel"
          style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            marginTop: '4px',
            zIndex: 100,
            background: 'var(--bg-panel-solid, #ffffff)',
            border: '1px solid var(--border-color)',
            borderRadius: '8px',
            boxShadow: 'var(--shadow-lg)',
            width: '250px',
            padding: '8px',
            color: 'var(--text-main)'
          }}
        >
          <div style={{ position: 'relative', marginBottom: '8px' }}>
            <Search size={14} style={{ position: 'absolute', left: '8px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              type="text"
              placeholder="Search..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{
                width: '100%',
                padding: '6px 8px 6px 28px',
                borderRadius: '4px',
                background: 'var(--bg-input, #f8fafc)',
                border: '1px solid var(--border-color)',
                color: 'var(--text-main)',
                outline: 'none'
              }}
            />
          </div>

          <div style={{ maxHeight: '210px', overflowY: 'auto' }}>
            <label style={{ display: 'flex', alignItems: 'center', padding: '6px', cursor: 'pointer', borderBottom: '1px solid var(--border-subtle)', fontWeight: 600 }}>
              <input
                type="checkbox"
                checked={isAllSelected}
                onChange={handleToggleSelectAll}
                style={{ marginRight: '8px' }}
              />
              (Select All)
            </label>
            {filteredOptions.slice(0, 250).map((opt) => (
              <label key={opt} style={{ display: 'flex', alignItems: 'center', padding: '6px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={activeSelected.includes(opt)}
                  onChange={() => handleToggleOption(opt)}
                  style={{ marginRight: '8px' }}
                />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{opt}</span>
              </label>
            ))}
            {filteredOptions.length === 0 && (
              <div style={{ padding: '8px', fontSize: '0.8rem', color: 'var(--text-muted)', textAlign: 'center' }}>No options found</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
