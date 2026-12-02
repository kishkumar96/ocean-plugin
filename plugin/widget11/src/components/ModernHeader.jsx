import React from 'react';
import { formatAge, formatTvt, formatUtc } from '../utils/timeZones';

// Beyond this the header flags the forecast as possibly out of date.
const STALE_AFTER_HOURS = 24;

const ModernHeader = ({ modelRunTime = null, loading = false }) => {
  const [now, setNow] = React.useState(new Date());

  React.useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  const ageHours = modelRunTime ? (now.getTime() - modelRunTime.getTime()) / 3600000 : null;
  const stale = ageHours !== null && ageHours > STALE_AFTER_HOURS;

  let status;
  if (loading) {
    status = { color: '#f59e0b', text: 'Loading forecast…' };
  } else if (modelRunTime && formatUtc(modelRunTime)) {
    const age = formatAge(modelRunTime, now);
    status = {
      color: stale ? '#f59e0b' : '#10b981',
      text: `Model run (est.) ${formatUtc(modelRunTime)}${age ? ` · ${age}` : ''}${stale ? ' · may be out of date' : ''}`,
      title: `${formatTvt(modelRunTime)}. Estimated from the first forecast time step, not read from the model.`,
    };
  } else {
    status = { color: '#9ca3af', text: 'Forecast run time unavailable' };
  }

  return (
    <nav style={{
      background: 'linear-gradient(135deg, #0a2463 0%, #1e3a5f 40%, #2e5266 70%, #3e7b69 100%)',
      minHeight: '60px',
      padding: '0 30px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      position: 'relative',
      zIndex: 1001,
      boxShadow: '0 2px 20px rgba(0,0,0,0.3)',
      borderBottom: '1px solid rgba(255,255,255,0.1)'
    }}>
      {/* Logo and Title */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '15px'
      }}>
        <img 
          src={process.env.PUBLIC_URL + '/COSPPaC_white_crop2.png'} 
          alt="COSPPaC Logo" 
          height="35" 
          style={{ 
            filter: 'brightness(0) saturate(100%) invert(100%)',
            transition: 'filter 0.3s ease'
          }}
        />
        <div>
          <h1 style={{
            margin: 0,
            color: '#00d4ff',
            fontSize: '1.5rem',
            fontWeight: '700',
            textShadow: '0 2px 4px rgba(0,0,0,0.3)',
            background: 'linear-gradient(45deg, #00d4ff, #90e0ef)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            backgroundClip: 'text'
          }}>
            Tuvalu Wave and Inundation Forecast System
          </h1>
          <p style={{
            margin: 0,
            color: 'rgba(255,255,255,0.8)',
            fontSize: '0.9rem',
            fontWeight: '300'
          }}>
            Marine Forecasting • Pacific Community (SPC) Data
          </p>
        </div>
      </div>

      {/* Controls */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '20px'
      }}>
        {/* Forecast freshness and current time (TVT and UTC) */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }} title={status.title}>
          <div className="pulse-dot" style={{
            width: '8px',
            height: '8px',
            borderRadius: '50%',
            backgroundColor: status.color,
            boxShadow: `0 0 6px ${status.color}`
          }}></div>
          <span style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.7)' }}>{status.text}</span>
          <span style={{
            fontSize: '0.8rem',
            color: 'rgba(255,255,255,0.5)',
            marginLeft: '10px'
          }}>
            Now: {formatTvt(now)} · {formatUtc(now)}
          </span>
        </div>
      </div>

      {/* Add the pulse animation as a style tag */}
      <style dangerouslySetInnerHTML={{__html: `
        .pulse-dot {
          animation: pulse-animation 2s infinite;
        }
        @keyframes pulse-animation {
          0% { transform: scale(1); opacity: 1; }
          50% { transform: scale(1.2); opacity: 0.7; }
          100% { transform: scale(1); opacity: 1; }
        }
      `}} />
    </nav>
  );
};

export default ModernHeader;
