//! Devnet 시연용 테스트 USDC 헬퍼. 민트 권한은 민트 PDA 자기 자신이 가지므로
//! 별도 서버/비밀키 없이 누구나 1,000 USDC를 발급받을 수 있다. (메인넷 사용 금지)
use anchor_lang::prelude::*;
use anchor_spl::{
    associated_token::AssociatedToken,
    token::{self, Mint, MintTo, Token, TokenAccount},
};

use crate::*;

#[derive(Accounts)]
pub struct InitTestMint<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,

    #[account(
        init,
        payer = payer,
        seeds = [TEST_MINT_SEED],
        bump,
        mint::decimals = TEST_MINT_DECIMALS,
        mint::authority = mint,
    )]
    pub mint: Account<'info, Mint>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

pub fn handle_init_test_mint(_ctx: Context<InitTestMint>) -> Result<()> {
    msg!("test USDC mint created");
    Ok(())
}

#[derive(Accounts)]
pub struct Faucet<'info> {
    pub user: Signer<'info>,

    #[account(mut, seeds = [TEST_MINT_SEED], bump)]
    pub mint: Account<'info, Mint>,

    #[account(
        mut,
        associated_token::mint = mint,
        associated_token::authority = user,
    )]
    pub user_token: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
}

pub fn handle_faucet(ctx: Context<Faucet>) -> Result<()> {
    let bump = ctx.bumps.mint;
    let seeds: &[&[u8]] = &[TEST_MINT_SEED, &[bump]];
    token::mint_to(
        CpiContext::new_with_signer(
            ctx.accounts.token_program.key(),
            MintTo {
                mint: ctx.accounts.mint.to_account_info(),
                to: ctx.accounts.user_token.to_account_info(),
                authority: ctx.accounts.mint.to_account_info(),
            },
            &[seeds],
        ),
        FAUCET_AMOUNT,
    )?;
    Ok(())
}
