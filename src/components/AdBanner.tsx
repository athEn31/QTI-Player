import React, { useEffect, useRef } from 'react';
import './AdBanner.css';

/**
 * AdBanner — Google AdSense display ad unit.
 *
 * Props:
 *   slot     — Your ad-unit slot ID (from AdSense dashboard, e.g. "1234567890")
 *   format   — 'auto' | 'rectangle' | 'horizontal' | 'vertical'  (default: 'auto')
 *   style    — Optional extra inline styles for the wrapper
 */
interface AdBannerProps {
    slot: string;
    format?: 'auto' | 'rectangle' | 'horizontal' | 'vertical';
    style?: React.CSSProperties;
    className?: string;
}

declare global {
    interface Window {
        adsbygoogle: unknown[];
    }
}

const AdBanner: React.FC<AdBannerProps> = ({
    slot,
    format = 'auto',
    style,
    className = '',
}) => {
    const adRef = useRef<HTMLModElement>(null);
    const pushed = useRef(false);

    useEffect(() => {
        // Only push once per mount to avoid duplicate-ad errors
        if (pushed.current) return;
        pushed.current = true;
        try {
            (window.adsbygoogle = window.adsbygoogle || []).push({});
        } catch (e) {
            console.warn('AdSense push error:', e);
        }
    }, []);

    return (
        <div className={`ad-banner-wrapper ${className}`} style={style}>
            <span className="ad-label">Advertisement</span>
            <ins
                ref={adRef}
                className="adsbygoogle"
                style={{ display: 'block' }}
                data-ad-client="ca-pub-4448156223507321"
                data-ad-slot={slot}
                data-ad-format={format}
                data-full-width-responsive="true"
            />
        </div>
    );
};

export default AdBanner;
