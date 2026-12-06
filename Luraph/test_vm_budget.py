"""Synthetic tests for bounded constant discovery and snapshot handling."""
import contextlib
import io
import os
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent / 'archive147' / 'engine'))
from obfuscators.luraph_v15 import driver, devirt

LATEST = '{"tables":{},"pid_of_table":{},"protos":{}}'


class TestDiscoveryBudget(unittest.TestCase):
    def run_case(self, bounded, fail_rerun=False):
        clock=[0.0]; events=[]; path_holder={}
        with tempfile.TemporaryDirectory() as tmp:
            protos=Path(tmp)/'protos.json';protos.write_text('initial')
            result=Path(tmp)/'result.luau'
            job=SimpleNamespace(args=SimpleNamespace(devirt_rounds=10),source_path='synthetic',walk_seconds=0.25,
                credit_header=lambda:'-- synthetic\n', write=lambda path,text: Path(path).write_text(text))
            if bounded:
                job.devirt_discovery_seconds=3.0
                job.devirt_checkpoint=str(Path(tmp)/'bounded-checkpoint.luau')
            def run(fn, *args):
                if fn is devirt.collect_requests:
                    events.append(('collect',protos.read_text()));clock[0]+=1
                    calls=sum(e[0]=='collect' for e in events)
                    reqs={'r1'} if calls==1 else {'r1','r2'} if bounded else {'r1'}
                    return {'errors':1,'functions':1,'walked':1,'fetched':0},reqs,''
                self.assertIs(fn,devirt.lift_program)
                events.append(('lift',protos.read_text()))
                return 'return 1',{'functions':1,'errors':0,'fallbacks':0},{'r1'},''
            def rerun(cfg):
                events.append(('rerun',cfg['force_req']));clock[0]+=2
                return (None,'failure') if fail_rerun else ('\x00PROTOS ' + LATEST + '\n','')
            with patch.object(driver.time,'monotonic',side_effect=lambda:clock[0]), \
                 patch.object(devirt,'run_big_stack',side_effect=run), \
                 patch.object(devirt,'finish_text',side_effect=lambda x:x), \
                 patch.dict(os.environ,{'DEVIRT_FULL_ROUNDS':''}):
                driver.devirtualize(job,str(protos),str(result),{},rerun)
            path_holder['result']=result.read_text()
            path_holder['checkpoint']=(Path(job.devirt_checkpoint).read_text() if bounded and Path(job.devirt_checkpoint).exists() else None)
        return events,path_holder['result'],path_holder['checkpoint']

    def test_bounded_checkpoint_then_continues_to_newer_result(self):
        events,text,checkpoint=self.run_case(True)
        self.assertEqual(events,[('collect','initial'),('rerun','r1'),('lift',LATEST),
                                 ('collect',LATEST),('rerun','r1;r2'),
                                 ('collect',LATEST),('lift',LATEST)])
        self.assertIn('return 1',text)
        self.assertIn('Partial VM checkpoint',checkpoint)
        self.assertIn('return 1',checkpoint)

    def test_full_lift_without_budget_keeps_request_rounds(self):
        events,text,checkpoint=self.run_case(False)
        self.assertEqual(events,[('collect','initial'),('rerun','r1'),('collect',LATEST),('lift',LATEST)])
        self.assertIn('return 1',text);self.assertIsNone(checkpoint)

    def test_failed_request_keeps_last_valid_snapshot(self):
        events,text,checkpoint=self.run_case(True,fail_rerun=True)
        self.assertEqual(events,[('collect','initial'),('rerun','r1'),('lift','initial')])
        self.assertIn('return 1',text);self.assertIsNone(checkpoint)

    def test_malformed_rerun_after_full_lift_retains_last_valid_result(self):
        for response in ('not json', '{}', '{"tables":[],"pid_of_table":{},"protos":{}}'):
            with self.subTest(response=response), tempfile.TemporaryDirectory() as tmp:
                protos=Path(tmp)/'protos.json';protos.write_text('initial')
                result=Path(tmp)/'result.luau';seen=[]
                job=SimpleNamespace(args=SimpleNamespace(devirt_rounds=3),source_path='synthetic',
                    credit_header=lambda:'-- synthetic\n',write=lambda path,text:Path(path).write_text(text))
                def run(fn,*args):
                    self.assertIs(fn,devirt.lift_program)
                    seen.append(protos.read_text())
                    return 'return 42',{'functions':1,'errors':1,'fallbacks':0},{'r1'},''
                log=io.StringIO()
                with contextlib.redirect_stderr(log), patch.object(devirt,'run_big_stack',side_effect=run), \
                     patch.object(devirt,'finish_text',side_effect=lambda x:x), \
                     patch.dict(os.environ,{'DEVIRT_FULL_ROUNDS':'1'}):
                    driver.devirtualize(job,str(protos),str(result),{},lambda _:('\x00PROTOS '+response+'\n',''))
                self.assertIn('LURAPH_CONSTANTS_INCOMPLETE',log.getvalue())
                self.assertEqual(seen,['initial'])
                self.assertEqual(protos.read_text(),'initial')
                self.assertIn('return 42',result.read_text())

    def test_valid_rerun_after_full_lift_uses_new_snapshot(self):
        with tempfile.TemporaryDirectory() as tmp:
            protos=Path(tmp)/'protos.json';protos.write_text('initial')
            result=Path(tmp)/'result.luau';seen=[]
            job=SimpleNamespace(args=SimpleNamespace(devirt_rounds=2),source_path='synthetic',
                credit_header=lambda:'-- synthetic\n',write=lambda path,text:Path(path).write_text(text))
            def run(fn,*args):
                seen.append(protos.read_text())
                return ('return 1' if len(seen)==1 else 'return 2'),{'functions':1,'errors':1,'fallbacks':0},{'r1'},''
            with patch.object(devirt,'run_big_stack',side_effect=run), \
                 patch.object(devirt,'finish_text',side_effect=lambda x:x), \
                 patch.dict(os.environ,{'DEVIRT_FULL_ROUNDS':'1'}):
                driver.devirtualize(job,str(protos),str(result),{},lambda _:('\x00PROTOS '+LATEST+'\n',''))
            self.assertEqual(seen,['initial',LATEST]);self.assertIn('return 2',result.read_text())

    def test_round_limit_reports_unresolved_requests(self):
        with tempfile.TemporaryDirectory() as tmp:
            protos=Path(tmp)/'protos.json';protos.write_text('initial')
            result=Path(tmp)/'result.luau';log=io.StringIO()
            job=SimpleNamespace(args=SimpleNamespace(devirt_rounds=1),source_path='synthetic',
                credit_header=lambda:'-- synthetic\n',write=lambda path,text:Path(path).write_text(text))
            def run(fn,*args):
                if fn is devirt.collect_requests:
                    return {'functions':1,'walked':1,'errors':0,'fetched':0},{'r1'},''
                return 'return 1',{'functions':1,'errors':0,'fallbacks':0},{'r1'},''
            with contextlib.redirect_stderr(log), patch.object(devirt,'run_big_stack',side_effect=run), \
                 patch.object(devirt,'finish_text',side_effect=lambda x:x), \
                 patch.dict(os.environ,{'DEVIRT_FULL_ROUNDS':''}):
                driver.devirtualize(job,str(protos),str(result),{},lambda _:self.fail('unexpected rerun'))
            self.assertIn('LURAPH_CONSTANTS_INCOMPLETE',log.getvalue())

if __name__=='__main__':unittest.main()
