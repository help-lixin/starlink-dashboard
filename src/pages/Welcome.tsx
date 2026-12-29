/**
 * 工作台（首页）。
 * 仅保留「用户总数 / 在线会话」两张统计卡（2026-12-29 按用户反馈精简：
 * 移除插件实例占位卡与欢迎横幅；图表能力后续迭代再议）。
 */
import { PageContainer } from '@ant-design/pro-components';
import { Card, Col, Row, Statistic } from 'antd';
import React from 'react';

const Welcome: React.FC = () => (
  <PageContainer title={false}>
    <Row gutter={[16, 16]}>
      <Col xs={24} sm={12}>
        <Card>
          <Statistic title="用户总数" value="-" />
        </Card>
      </Col>
      <Col xs={24} sm={12}>
        <Card>
          <Statistic title="在线会话" value="-" />
        </Card>
      </Col>
    </Row>
  </PageContainer>
);

export default Welcome;
