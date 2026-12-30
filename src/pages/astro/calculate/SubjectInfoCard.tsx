/**
 * 制图人信息卡（原型定稿：姓名/出生时间/地点/经纬度/时区/回归黄道+宫位制；
 * 无时主星行——2026-12 产品裁决移除）。
 */
import React from 'react';

export interface SubjectInfo {
  name: string;
  /** `1986-07-10 16:50` */
  birthText: string;
  place: string;
  /** `112 E 07  28 N 00` */
  coordText: string;
  /** `UTC +8.00` */
  gmtText: string;
  /** `普拉西德制` */
  houseLabel: string;
}

const SubjectInfoCard: React.FC<{ info: SubjectInfo }> = ({ info }) => (
  <div className="chart-card" data-pw="info-card">
    <div className="chart-info-name" data-pw="info-name">
      {info.name}
    </div>
    <div className="chart-info-row">
      <span className="chart-ic">🕐</span>
      <span data-pw="info-birth">{info.birthText}</span>
    </div>
    <div className="chart-info-row">
      <span className="chart-ic">📍</span>
      <span data-pw="info-place">{info.place}</span>
    </div>
    <div className="chart-info-row">
      <span className="chart-indent" data-pw="info-coord">
        {info.coordText}
      </span>
    </div>
    <div className="chart-info-row">
      <span className="chart-ic">🌐</span>
      <span data-pw="info-gmt">时区: {info.gmtText}</span>
    </div>
    <div className="chart-info-row">
      <span className="chart-ic">⊕</span>
      <span data-pw="info-house">回归黄道 {info.houseLabel}</span>
    </div>
  </div>
);

export default SubjectInfoCard;
