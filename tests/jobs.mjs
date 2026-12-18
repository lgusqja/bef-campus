import assert from 'node:assert/strict';
import { jobListing } from '../api/jobs.js';
import { jobCommand, filterJobs } from '../public/js/jobs.js';
import { publicFeed } from '../api/_publicdata.js';

const row = {
  jobNm: '도서 정리원',
  busplaName: 'A &amp; B',
  compAddr: '서울특별시 중구',
  termDate: '2026-12-01~2026-12-19',
  empType: '시간제',
  enterType: '무관',
  reqCareer: '0년개월',
  envStndWalk: '일부 서서하는 작업 가능',
};
const job = jobListing(row, '20261219');
assert.equal(job.company, 'A & B');
assert.equal(job.env.length, 1);
assert(!jobListing(row, '20261220'));
assert(!jobListing(row, '20261130'));
assert.equal(filterJobs([job], jobCommand('서울 신입 채용 공고 찾아줘')).length, 1);
assert.equal(filterJobs([job], jobCommand('계약직 일자리 보여줘')).length, 0);
assert(!jobCommand('취업 지원금 알려줘'));
assert.equal(filterJobs([job], { query: '도서정리' }).length, 1);
assert.equal(filterJobs([{ ...job, env: [] }], { env: true }).length, 0);
assert.equal(filterJobs([{ ...job, career: '1년0개월' }], { beginner: true }).length, 0);

// 네트워크 없이 공통 설정과 개별 설정의 우선순위, 오류 시 키 비노출 확인
const feed = publicFeed({
  name: 'test',
  endpoint: 'https://example.invalid/',
  size: 10,
  override: 'KEAD_API_KEY',
  listing: jobListing,
  prepare: (a) => a,
});
const request = () =>
  new Promise((resolve) =>
    feed(
      { method: 'GET' },
      {
        setHeader() {},
        end(body) {
          resolve([this.statusCode, body]);
        },
      },
    ),
  );
delete process.env.KEAD_API_KEY;
delete process.env.PUBLIC_DATA_API_KEY;
assert.equal((await request())[0], 503);
let sentKey;
globalThis.fetch = async (url) => {
  sentKey = new URL(url).searchParams.get('serviceKey');
  throw Error(url);
};
process.env.PUBLIC_DATA_API_KEY = 'test-common';
const [status, body] = await request();
assert.equal(status, 502);
assert.equal(sentKey, 'test-common');
assert(!body.includes(sentKey));
process.env.KEAD_API_KEY = 'test-override';
await request();
assert.equal(sentKey, 'test-override');
console.log('✓ 채용 모집 기간, 근무 조건, 음성 검색, 공통·개별 인증키 및 오류 처리');
